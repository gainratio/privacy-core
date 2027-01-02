import { DETECTOR_VERSION, detect as detect032 } from "privacy-core-0.3.2";
import { describe, expect, it } from "vitest";
import { detect, type EntityType } from "../src/index.js";

/**
 * RECALL FLOOR: nothing the published 0.3.2 hides may leak from a later release.
 *
 * The oracle is the published package itself, installed from npm under an alias
 * and pinned by hash in the lockfile, so no edit here can move it. Both detectors
 * read the same random text, and every letter or digit 0.3.2 hides must still be
 * hidden. The text is soup on purpose: labels, values, halves of values and glue
 * in any order, because a rule that grows too greedy fails next to a neighbour
 * nobody thought of, not on a tidy example.
 */
const SOUP = [
  "Account number: |Account number: 000123456789|Account number:\n123456",
  "Routing number: |Routing number: 021000021|Routing number:123456789",
  "SSN|Visa|USD|call|IBAN|and|o|x|K|josé|May|912|70|1234|+1|1|(415)|415|555",
  "000123456789|021000021|123456|123456789|123-45-6789|912 70 1234|345.67.8901",
  "4111|1111|111111|4111111111111111|4242 4242 4242 4242|3782 822463 10005",
  "55555555 55554444|4222-2222-2222-2|0132|555-0132|415-555-0148|212.555.0187",
  "GB82|WEST|5698|7654|32|GB82 WEST 1234 5698 7654 32|NO9386011117947",
  "$|$7.45|$1,482.10|$329|01/14/2026|01|14|2026|@|example.com|x@y.z",
  "ada.lovelace@example.com|Ada Lovelace|Alan Turing|Amazon|Whole Foods",
  " | | | | | |-|-|.|.|,|/|'|&|_|:|#|+|(|)|\n|\t|\u00a0|\u2013",
  "\\n|\\n|\\t|\\|\\routing number: 021000021|\uff13|\uff14\uff12|\u0664|\uff1a|\uff0c",
]
  .join("|")
  .split("|");

const LINES = 40_000;
/** Seconds on a quiet machine, but four times that on a busy one. */
const TIMEOUT_MS = 60_000;
const MOST_PIECES = 14;

/** A seeded 32-bit generator, so a failure is the same on every machine. */
function seeded(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

const below = seeded(0x0320);
const LINES_OF_SOUP = Array.from({ length: LINES }, () =>
  Array.from(
    { length: 2 + below(MOST_PIECES - 1) },
    () => SOUP[below(SOUP.length)],
  ).join(""),
);

/** What 0.3.2 hid in `text` that the current detector leaves readable. */
function lost(text: string): string[] {
  const spans = detect(text);
  const readable = (at: number) =>
    /[\p{L}\p{N}]/u.test(text.charAt(at)) &&
    !spans.some((span) => span.start <= at && at < span.end);
  return detect032(text)
    .filter(({ start, value }) =>
      Array.from(value, (_, i) => start + i).some(readable),
    )
    .map(({ type, value }) => `${type} ${value} in ${JSON.stringify(text)}`);
}

describe("0.3.2 recall floor", { timeout: TIMEOUT_MS }, () => {
  it("is measured against the published 0.3.2 and not this checkout", () => {
    expect(DETECTOR_VERSION).toBe("2");
  });

  it("still hides every letter and digit 0.3.2 hid", () => {
    const found = LINES_OF_SOUP.flatMap(lost);
    expect(found.slice(0, 10), `${found.length} values lost`).toEqual([]);
  });

  it("feeds 0.3.2 plenty of every kind of value it knows", () => {
    const seen = new Map<EntityType, number>();
    for (const { type } of LINES_OF_SOUP.flatMap((text) => detect032(text))) {
      seen.set(type, (seen.get(type) ?? 0) + 1);
    }
    expect(seen.size).toBe(11);
    expect(Math.min(...seen.values())).toBeGreaterThan(500);
  });
});
