import { detect as detect032 } from "privacy-core-0.3.2";
import { describe, expect, it } from "vitest";
import {
  detect,
  type EntityType,
  redactForEgress,
  type Span,
  Vault,
} from "../src/index.js";
import {
  HIDDEN,
  HIDDEN_ANYWAY,
  LEFT_ALONE,
  MISSED,
} from "./support/everyday-formats.js";

/**
 * How well the detector reads the ways people really write private values, and how
 * much ordinary text it takes by mistake. The text is in
 * `support/everyday-formats.ts`; "before" is the published 0.3.2.
 */

/** A line as somebody typed it: without the « and » around its private part. */
const typed = (line: string) => line.replace(/[«»]/g, "");

/** All that may be sent of a line: a label for each private part, the rest as it was. */
function sendable(line: string, type: EntityType): string {
  let count = 0;
  return line.replace(/«[^»]*»/g, () => `[${type}_${++count}]`);
}

const sent = async (text: string) =>
  (await redactForEgress(text, new Vault())).redactedText;

describe.each(HIDDEN)("%s", (type, lines) => {
  it.each(lines)("hides all of it, and nothing else: %s", async (line) => {
    expect(await sent(typed(line))).toBe(sendable(line, type));
  });

  it("leaves no piece behind, whatever stands right beside it", async () => {
    const beside = [
      ["", "."],
      ["", ", thanks"],
      ["", "\nBye"],
      ["(", ")"],
      ['"', '"'],
      ["**", "**"],
    ] as const;
    for (const [before, after] of beside) {
      for (const line of lines) {
        const wrapped = line.replace(/«[^»]*»/g, `${before}$&${after}`);
        expect(await sent(typed(wrapped))).toBe(sendable(wrapped, type));
      }
    }
  });
});

describe("ordinary text", () => {
  it.each(LEFT_ALONE)("is left alone: %s", (line) => {
    expect(detect(line)).toEqual([]);
  });

  it.each(HIDDEN_ANYWAY)("is hidden anyway: %s", (line) => {
    expect(detect(line)).not.toEqual([]);
  });
});

/** Whether every letter and digit between « and » is covered by what `find` found. */
function hides(find: (text: string) => Span[], line: string): boolean {
  const spans = find(typed(line));
  let at = 0;
  let inside = false;
  for (const character of line.split("")) {
    if (character === "«" || character === "»") {
      inside = character === "«";
      continue;
    }
    const position = at++;
    if (!inside || !/[\p{L}\p{N}]/u.test(character)) continue;
    const covered = spans.some((s) => s.start <= position && position < s.end);
    if (!covered) return false;
  }
  return true;
}

describe("the count, before (0.3.2) and after", () => {
  const caught = (lines: readonly string[]) => [
    lines.length,
    lines.filter((line) => hides(detect032, line)).length,
    lines.filter((line) => hides(detect, line)).length,
  ];

  it("of private values hidden whole", () => {
    const missed = MISSED.map(([line]) => line);
    expect([
      ...HIDDEN.map(([type, lines]) => [type, ...caught(lines)]),
      ["not found", ...caught(missed)],
    ]).toEqual([
      // kind, lines, before, after
      ["ACCOUNT", 28, 0, 28],
    ]);
  });

  it("of ordinary lines that lose something", () => {
    const ordinary = [...LEFT_ALONE, ...HIDDEN_ANYWAY];
    const wronglyHidden = (find: (text: string) => Span[]) =>
      ordinary.filter((line) => find(line).length > 0).length;
    expect([
      ordinary.length,
      wronglyHidden(detect032),
      wronglyHidden(detect),
    ]).toEqual([0, 0, 0]);
  });
});
