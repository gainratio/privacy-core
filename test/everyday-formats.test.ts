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

/**
 * All that may be sent of a line: a label for each private part, the rest as it was.
 *
 * An email address takes the letter of a written-out `\n` along. It may be a line break,
 * but `Outlook\nina@example.com.ost` is a file, and then the `n` is part of the address.
 */
function sendable(line: string, type: EntityType): string {
  const secret = type === "EMAIL" ? /(?:(?<=\\)[nrt])?«[^»]*»/g : /«[^»]*»/g;
  let count = 0;
  return line.replace(secret, () => `[${type}_${++count}]`);
}

const sent = async (text: string) =>
  (await redactForEgress(text, new Vault())).redactedText;

/** The same text with digits from another script, the one whose 0 is `zero`. */
const withDigitsFrom = (zero: number) => (text: string) =>
  text.replace(/\d/g, (digit) => String.fromCharCode(zero + Number(digit)));

/** The same text as a Japanese or Chinese keyboard types it: `４１１１`, `（４１５）`. */
const inFullWidth = (text: string) =>
  text.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

const OTHER_WAYS_TO_TYPE = [
  ["Arabic digits", withDigitsFrom(0x0660)],
  ["Persian digits", withDigitsFrom(0x06f0)],
  ["Hindi digits", withDigitsFrom(0x0966)],
  ["full-width characters", inFullWidth],
] as const;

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
      // Line breaks and tabs written out, as JSON and logs have them
      ["\\n", "\\n"],
      ["\\t", "\\r\\n"],
    ] as const;
    for (const [before, after] of beside) {
      for (const line of lines) {
        const wrapped = line.replace(/«[^»]*»/g, `${before}$&${after}`);
        expect(await sent(typed(wrapped))).toBe(sendable(wrapped, type));
      }
    }
  });

  it.each(lines)(
    "hides it after a written-out line break: %s",
    async (line) => {
      const note = JSON.stringify({ note: `Hi,\n${line}` });
      expect(await sent(typed(note))).toBe(sendable(note, type));
    },
  );

  it.each(OTHER_WAYS_TO_TYPE)("hides all of it in %s", async (_, retyped) => {
    for (const line of lines.map(retyped)) {
      expect(await sent(typed(line))).toBe(sendable(line, type));
    }
  });
});

describe("digits from any script", () => {
  /** The 0 of every script whose digits take one character each. */
  const ZEROS = Array.from({ length: 0x10000 }, (_, code) => code).filter(
    (code) =>
      /\p{Nd}/u.test(String.fromCharCode(code)) &&
      !/\p{Nd}/u.test(String.fromCharCode(code - 1)),
  );

  it("are read as 0 to 9", async () => {
    expect(ZEROS.length).toBeGreaterThan(30);
    for (const zero of ZEROS) {
      const typed = withDigitsFrom(zero)("Card: 4012 8888 8888 1881.");
      expect(await sent(typed), typed).toBe("Card: [CARD_1].");
    }
  });

  it("do not run into a number in other digits", async () => {
    const twice = "4111111111111111\uff12\u56de"; // in Japanese, with a full-width 2
    expect(await sent(twice)).toBe("[CARD_1]\uff12\u56de");
  });
});

describe("a backslash and a letter that are not a line break", () => {
  it("leave the word they begin a label", async () => {
    expect(await sent("C:\\routing number 021000021")).toBe(
      "C:\\routing number [ROUTING_1]",
    );
  });

  it("leave an address whole", async () => {
    expect(await sent("Outlook\\nina@example.com")).toBe("Outlook\\[EMAIL_1]");
  });
});

describe("ordinary text", () => {
  it.each(LEFT_ALONE)("is left alone: %s", (line) => {
    expect(detect(line)).toEqual([]);
  });

  it.each([
    ["a JSON string", (line: string) => `\\n${line}\\n`] as const,
    ...OTHER_WAYS_TO_TYPE,
  ])("is left alone in %s", (_, retyped) => {
    for (const line of LEFT_ALONE.map(retyped))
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
      ["ACCOUNT", 28, 1, 28],
      ["ROUTING", 16, 1, 16],
      ["SSN", 20, 4, 20],
      ["CARD", 18, 7, 18],
      ["PHONE", 32, 4, 32],
      ["AMOUNT", 39, 2, 39],
      ["DATE", 23, 2, 23],
      ["EMAIL", 7, 4, 7],
      ["IBAN", 10, 2, 10],
      ["not found", 37, 0, 0],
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
    ]).toEqual([104, 9, 16]);
  });
});
