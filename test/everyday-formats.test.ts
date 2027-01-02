import { readFileSync } from "node:fs";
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
  SPREAD_OUT,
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

/** A page from docs/, without its line breaks. */
const page = (file: string) =>
  readFileSync(new URL(`../docs/${file}`, import.meta.url), "utf8").replace(
    /\s+/g,
    " ",
  );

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
        // At the start of a line, it could be a row of a table.
        if (before.startsWith("\\") && SPREAD_OUT.includes(line)) continue;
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

describe("characters that nobody sees", () => {
  it.each([
    ["a zero-width space", "ada\u200b@example.com"],
    ["a soft hyphen", "ada.love\u00adlace@example.com"],
    ["one in the domain", "ada@example\u200b.com"],
  ])("are part of an address: %s", async (_, address) => {
    expect(await sent(`Write to ${address}.`)).toBe("Write to [EMAIL_1].");
  });

  it("stay where they are around a value", async () => {
    // Phones put these around a number that is copied from the contacts.
    expect(await sent("Call \u202a+1 (415) 555-0132\u202c.")).toBe(
      "Call \u202a[PHONE_1]\u202c.",
    );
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

describe("what the page says is still sent", () => {
  const missed = MISSED.map(([kind, line, why, inWords]) => ({
    kind,
    line,
    why,
    inWords,
  }));

  it.each(missed)("$kind: $line ($why)", ({ line, inWords }) => {
    expect(hides(detect, line)).toBe(false);
    const privatePart = line.replace(/^[^«]*«|»[^»]*$/g, "");
    const examples = [typed(line), privatePart].map((text) => `\`${text}\``);
    const written = inWords ? [inWords] : examples;
    expect(
      written.filter((text) => page("DETECTION.md").includes(text)),
    ).not.toEqual([]);
  });
});

describe("the count, before (0.3.2) and after", () => {
  it("of private values hidden whole", () => {
    const kinds = new Map<string, readonly string[]>([
      ...HIDDEN,
      ["OTHER", []],
    ]);
    const counts = Array.from(kinds, ([kind, hidden]) => {
      const missed = MISSED.flatMap(([type, line]) =>
        type === kind ? [line] : [],
      );
      const lines = [...hidden, ...missed];
      const caughtBy = (find: (text: string) => Span[]) =>
        lines.filter((line) => hides(find, line)).length;
      return [
        kind,
        lines.length,
        caughtBy(detect032),
        caughtBy(detect),
      ] as const;
    });
    expect(counts).toEqual([
      // kind, lines, before, after
      ["ACCOUNT", 44, 1, 37],
      ["ROUTING", 16, 1, 16],
      ["SSN", 38, 6, 32],
      ["CARD", 45, 9, 40],
      ["PHONE", 50, 5, 44],
      ["AMOUNT", 44, 2, 39],
      ["DATE", 31, 2, 23],
      ["EMAIL", 25, 7, 20],
      ["IBAN", 12, 2, 12],
      ["OTHER", 7, 0, 0],
    ]);
    const total = (column: 1 | 2 | 3) =>
      counts.reduce((sum, row) => sum + row[column], 0);
    expect(page("DETECTION.md")).toContain(
      `has ${total(1)} made-up examples with a private value in them. Version 0.3.2 hides ${total(2)} of them and this code hides ${total(3)}.`,
    );
    expect(page("ARCHITECTURE.md")).toContain(
      `pastes ${total(3)} made-up examples into the demo`,
    );
  });

  it("of ordinary lines that lose something", () => {
    const ordinary = [...LEFT_ALONE, ...HIDDEN_ANYWAY];
    const wronglyHidden = (find: (text: string) => Span[]) =>
      ordinary.filter((line) => find(line).length > 0).length;
    const [before, after] = [wronglyHidden(detect032), wronglyHidden(detect)];
    expect([ordinary.length, before, after]).toEqual([137, 10, 16]);
    expect(page("DETECTION.md")).toContain(
      `has ${ordinary.length} ordinary lines. Version 0.3.2 takes something out of ${before} and this code out of ${after}.`,
    );
  });
});
