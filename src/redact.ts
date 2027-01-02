import { detect } from "./detect/detector.js";
import { normalized } from "./detect/normalize.js";
import { mintPendingRedaction, type PendingRedaction } from "./egress.js";
import {
  InputTooLargeError,
  PlaceholderCollisionError,
  ResidualValueError,
} from "./errors.js";
import type { AuditSink, Span } from "./types.js";
import type { Vault } from "./vault.js";

/**
 * The placeholder grammar (same shape `rehydrate` restores). Input containing
 * it would be indistinguishable from vault tokens after redaction.
 */
const PLACEHOLDER_SHAPE = /\[[A-Z]+_\d+\]/;

/** Maximum input size keeps synchronous detection bounded on the browser thread. */
export const MAX_REDACTION_INPUT_BYTES = 512 * 1024;
const UTF8_ENCODER = new TextEncoder();
const MAX_UTF8_BYTES_PER_CODE_UNIT = 3;

function exceedsInputCap(raw: string): boolean {
  if (raw.length * MAX_UTF8_BYTES_PER_CODE_UNIT <= MAX_REDACTION_INPUT_BYTES) {
    return false;
  }
  const probe = UTF8_ENCODER.encodeInto(
    raw,
    new Uint8Array(MAX_REDACTION_INPUT_BYTES + 1),
  );
  return probe.read < raw.length || probe.written > MAX_REDACTION_INPUT_BYTES;
}

/** A run of letters and digits, or one other character that is no space. */
const WORD = /[A-Za-z0-9]+|[^A-Za-z0-9\s]/gu;
const LETTER_OR_DIGIT = /[A-Za-z0-9]/;

/** Where each word begins. */
type Places = ReadonlyMap<string, readonly number[]>;

function placesOfWords(text: string): Places {
  const places = new Map<string, number[]>();
  for (const { 0: word, index } of text.matchAll(WORD)) {
    const same = places.get(word);
    if (same) same.push(index);
    else places.set(word, [index]);
  }
  return places;
}

/**
 * Whether `value` stands in `text` as a word of its own. A letter or a digit that touches
 * it makes it another one: `0123456789A` is no copy of 123456789, and no leak.
 */
function standsIn(text: string, places: Places, value: string): boolean {
  // Every word of the value has to be there, so look only where the rarest one is.
  const words = Array.from(value.matchAll(WORD), ({ 0: word, index }) => ({
    offset: index,
    starts: places.get(word) ?? [],
  }));
  const rarest = words.reduce((a, b) =>
    b.starts.length < a.starts.length ? b : a,
  );
  const touched = (at: number) => LETTER_OR_DIGIT.test(text.charAt(at));
  return rarest.starts.some((start) => {
    const at = start - rarest.offset;
    const copy = text.startsWith(value, at);
    return copy && !touched(at - 1) && !touched(at + value.length);
  });
}

/**
 * Fail closed if any detected value is still in the redacted output. `detect` covers every
 * copy of a value it found, so this is the net underneath it. A detected value is one the
 * tool already vaulted as PII; emitting a copy would leak it, so refuse rather than send.
 *
 * The output is read once, however many different values there are.
 */
function assertNoResidual(out: string, spans: readonly Span[]): void {
  const sent = normalized(out);
  const places = placesOfWords(sent);
  const types = new Map(spans.map(({ type, value }) => [value, type]));
  for (const [value, type] of types) {
    if (!standsIn(sent, places, normalized(value))) continue;
    throw new ResidualValueError(
      `a detected ${type} value survived redaction and would cross the wire ` +
        "verbatim (a duplicate the ruleset matched only once) — refusing to " +
        "emit a payload that leaks a value already known to be PII",
    );
  }
}

/**
 * THE ONLY legitimate constructor of a PendingRedaction.
 *
 * Detects PII, writes each raw value into the vault, and replaces it with a
 * stable placeholder. The result is a review PROPOSAL — it is NOT sendable.
 * Only the explicit `approve()` step turns it into the RedactedPayload
 * capability a provider will accept, and that holds even when detection finds
 * nothing: zero detections never auto-approve.
 */
export async function redactForEgress(
  raw: string,
  vault: Vault,
  audit?: AuditSink,
): Promise<PendingRedaction> {
  if (exceedsInputCap(raw)) {
    throw new InputTooLargeError(MAX_REDACTION_INPUT_BYTES);
  }
  const collision = raw.match(PLACEHOLDER_SHAPE);
  if (collision) {
    throw new PlaceholderCollisionError(
      `input already contains placeholder-shaped text ("${collision[0]}") — ` +
        "redacting it would make restore ambiguous, so the redaction is refused",
    );
  }
  const spans = detect(raw);
  // Rebuild text left-to-right, swapping each span for its vault token.
  let out = "";
  let cursor = 0;
  const placeholders: string[] = [];
  for (const s of spans) {
    out += raw.slice(cursor, s.start);
    const token = vault.tokenize(s.type, s.value);
    out += token;
    placeholders.push(token);
    cursor = s.end;
  }
  out += raw.slice(cursor);
  // Fail closed BEFORE auditing/minting: a redact that leaks is not a redact.
  assertNoResidual(out, spans);
  audit?.({ kind: "redact", at: Date.now(), placeholders });
  return mintPendingRedaction(out, vault.ref, placeholders);
}
