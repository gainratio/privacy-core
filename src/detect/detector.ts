import type { EntityType, Span } from "../types.js";
import { LONGEST_IBAN } from "./checksums.js";
import { normalized } from "./normalize.js";
import { MERCHANTS, NAMES, RULES } from "./patterns.js";
import type { Rule } from "./rule.js";

function dictSpans(
  text: string,
  type: EntityType,
  dict: readonly string[],
): Span[] {
  const out: Span[] = [];
  for (const term of dict) {
    let from = 0;
    let idx = text.indexOf(term, from);
    while (idx !== -1) {
      out.push({ type, value: term, start: idx, end: idx + term.length });
      from = idx + term.length;
      idx = text.indexOf(term, from);
    }
  }
  return out;
}

/**
 * What a match hides: the `value` after a label, or all of it. A gated rule hides the
 * longest valid value that begins there, if there is one.
 *
 * The regex engine only reports the longest match at a position, so a valid
 * card or IBAN followed by more digits/letters (`4111 1111 1111 1111 12/27`,
 * `GB82 WEST 1234 5698 7654 32 ABCD`) used to be matched too long, fail its
 * checksum, and leak whole.
 */
function spanOf(rule: Rule, m: RegExpExecArray): Span | undefined {
  const value = m.groups?.value ?? m[0];
  const valid = rule.accept?.(value) ?? true;
  const length = valid ? value.length : rule.shorter?.(value);
  if (length === undefined) return undefined;
  const start = m.index + m[0].length - value.length; // a value ends its match
  const end = start + length;
  return { type: rule.type, value: value.slice(0, length), start, end };
}

/** Where the next attempt of a rule begins after the match `m`. */
function nextStart(rule: Rule, m: RegExpExecArray, span?: Span): number {
  // "every-start": a real card preceded by another digit group (`#2 4111 …`,
  // a phone's last four) is otherwise hidden inside a longer, rejected
  // candidate that started too early. Each start is tried once and a gated
  // match is bounded, so this stays linear.
  if (rule.scan === "every-start") return m.index + 1;
  return span ? span.end : m.index + m[0].length;
}

function regexSpans(text: string, rule: Rule): Span[] {
  const out: Span[] = [];
  // A private copy: the shared RULES regex is global, so its lastIndex is state.
  const re = new RegExp(rule.re.source, rule.re.flags);
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    const span = spanOf(rule, m);
    if (span) out.push(span);
    // Overlaps between these spans are merged afterwards, so coverage only grows.
    re.lastIndex = nextStart(rule, m, span);
  }
  return out;
}

/** One number however it is spaced. An amount is not: `1500` can be anything. */
const NUMBERS: ReadonlySet<EntityType> = new Set<EntityType>([
  "CARD",
  "IBAN",
  "SSN",
  "ACCOUNT",
  "ROUTING",
  "PHONE",
]);

/** An IBAN is the longest number, so no copy has more letters and digits than that. */
const LONGEST_NUMBER = LONGEST_IBAN;
/** What stands between two pieces of one number: `4111 - 1111`. */
const WIDEST_GAP = 3;
/** In the list `1. 415-555-0132` the 1 counts the lines. It is no country code. */
const LIST_NUMBER = /^1[.)]\s/;

/** How another copy of this value can read. None, if the rules find every copy. */
function spellings({ type, value }: Span): readonly string[] {
  // The date rule passes over web addresses. A copy there reads just the same.
  if (type === "DATE") return [value];
  if (!NUMBERS.has(type)) return [];
  const number = value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (type === "PHONE") {
    const national = number.replace(/^1(?=\d{10}$)/, "");
    return [national, `1${national}`];
  }
  // The letters on its ends may be part of it, or of a word that touches it: `X12345678`,
  // `refGB82WEST12345698765432`.
  return [number, number.replace(/^[A-Z]+|[A-Z]+$/g, "")];
}

/** Looks a spelling up. */
type TypeOf = (spelling: string) => EntityType | undefined;

/** One run of letters, or one of digits: `ref123` is two. */
interface Word {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** The longest copy of a known value that begins at `start`, with the first word. */
function copyAt(
  text: string,
  start: number,
  words: readonly Word[],
  typeOf: TypeOf,
): Span | undefined {
  let copy: Span | undefined;
  let joined = "";
  let end = start;
  for (const word of words) {
    joined += word.text;
    const apart = word.start - end > WIDEST_GAP;
    if (apart || joined.length > LONGEST_NUMBER) break;
    end = word.end;
    const value = text.slice(start, end);
    const type = typeOf(joined) ?? typeOf(value);
    if (type) copy = { type, value, start, end };
  }
  return copy;
}

/**
 * Every other copy of a value that was found. The second time it may have no label, or
 * a style no rule knows (`4111_1111_1111_1111`), and somebody who sees one label
 * believes the number is hidden.
 *
 * A copy begins and ends where a word does. When 123456789 is known, `ref123456789` has a
 * copy in it, and `0123456789` is another number. Each word starts at most
 * `LONGEST_NUMBER` lookups, so this is linear.
 */
function repeatSpans(text: string, found: readonly Span[]): Span[] {
  // Reversed, because the last entry wins and the first span has the best type.
  const known = new Map(
    found
      .flatMap((span) => spellings(span).map((s) => [s, span.type] as const))
      .reverse(),
  );
  if (known.size === 0) return [];
  // Most pieces of a text have the wrong length, and that is quicker to see.
  const lengths = new Set(Array.from(known.keys(), (key) => key.length));
  const typeOf: TypeOf = (spelling) =>
    lengths.has(spelling.length) ? known.get(spelling) : undefined;
  const words = Array.from(text.matchAll(/[A-Za-z]+|[0-9]+/g), (m) => ({
    text: m[0].toUpperCase(),
    start: m.index,
    end: m.index + m[0].length,
  }));
  let covered = 0;
  return words.flatMap(({ start }, i) => {
    if (start < covered) return [];
    if (LIST_NUMBER.test(text.slice(start, start + 3))) return [];
    const next = words.slice(i, i + LONGEST_NUMBER);
    const copy = copyAt(text, start, next, typeOf);
    if (copy === undefined) return [];
    covered = copy.end;
    return [copy];
  });
}

/**
 * Merge overlapping spans into their UNION, keeping a sorted, disjoint set.
 *
 * Spans are ordered by start, longer first. A span that starts inside the one
 * before it EXTENDS that span to the later end (the earlier span's type is
 * kept, and a value is always the exact text of its span) instead of being
 * dropped. Dropping was a leak: in `3852631216 760-04-7660` a candidate card
 * covering `…1216 760` beat the SSN, and the SSN's `-04-7660` went out bare.
 * An overlap can therefore only ever widen what is redacted, never uncover it.
 *
 * `Array.prototype.sort` is stable (ES2019), so spans that tie on both offset
 * and length keep their input order — which is `RULES` order. That is the
 * documented type-priority channel: a label-gated ACCOUNT span beats the
 * bare-digit SSN span covering the same characters because ACCOUNT is listed
 * first.
 */
function mergeOverlaps(text: string, spans: readonly Span[]): Span[] {
  const sorted = [...spans].sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );
  const kept: Span[] = [];
  for (const s of sorted) {
    const last = kept[kept.length - 1];
    if (last === undefined || s.start >= last.end) {
      kept.push(s);
    } else if (s.end > last.end) {
      kept[kept.length - 1] = { ...last, end: s.end };
    }
  }
  return kept.map((s) => ({ ...s, value: text.slice(s.start, s.end) }));
}

/** What the rules and the dictionaries find in `text`. */
function spansIn(text: string): Span[] {
  return [
    ...RULES.flatMap((rule) => regexSpans(text, rule)),
    ...dictSpans(text, "MERCHANT", MERCHANTS),
    ...dictSpans(text, "NAME", NAMES),
  ];
}

/**
 * Detect PII spans deterministically from the FIXED ruleset in `patterns.ts`:
 * structured patterns, checksum/issuance validators, and the finance/name
 * dictionaries. Overlapping spans are merged into their union; the result is
 * sorted by start offset and non-overlapping.
 *
 * This is not "all PII" — it is exactly what `RULES`, `MERCHANTS` and `NAMES`
 * cover, published as a table in docs/DETECTION.md. Recall is the product:
 * anything not matched here leaks unless a human catches it in the preview. The
 * contextual NER tier that would widen recall is deliberately deferred (see
 * Roadmap).
 */
export function detect(text: string): Span[] {
  const spelled = normalized(text);
  // Both, because normalizing can join what was apart (in `4111111111111111２回` the 2
  // says "twice") and break up a word (`\routing number` has no line break in it).
  const found = [...new Set([text, spelled])].flatMap(spansIn);
  return mergeOverlaps(text, [...found, ...repeatSpans(spelled, found)]);
}
