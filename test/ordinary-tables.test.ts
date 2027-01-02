import { detect as detect032 } from "privacy-core-0.3.2";
import { describe, expect, it } from "vitest";
import { detect } from "../src/index.js";
import { type Hidden, hiddenOnlyBy } from "./support/compare.js";
import { seeded } from "./support/random.js";

/**
 * Two columns of numbers look a lot like the halves of one private number, and a row may
 * be called "Phone" or "Savings account". So the rules for everyday spellings are held to
 * this: they take nothing out of an ordinary table that the published 0.3.2 left in it.
 */
const TABLES = 2_000;
const ROWS = 6;
/** Seconds on a quiet machine, but four times that on a busy one. */
const TIMEOUT_MS = 60_000;

const below = seeded(0x7ab1e);
const oneOf = <T>(list: readonly T[]) => list[below(list.length)] as T;

const NAMES =
  "Rent|Phone|Mobile|Cell|Fax|Text|Visa|Credit card|Savings account|Account|Routing|Social Security|Acc|pH|Tin|Rtn".split(
    "|",
  );
const digits = (count: number) =>
  String(10 ** (count - 1) + below(9 * 10 ** (count - 1)));
const CELLS: readonly (() => string)[] = [
  ...[1, 2, 3, 4, 5, 6, 7].map((count) => () => digits(count)),
  ...[2, 3, 4, 5].map((count) => () => `${digits(count)}.${digits(2)}`),
  () => `${digits(2)},${digits(3)}`,
  () => `${digits(2)}%`,
  () => `$${digits(3)}.${digits(2)}`,
  () => String(2019 + below(8)),
];

type Row = readonly string[];
const FORMS: ReadonlyArray<readonly [string, (row: Row) => string]> = [
  ["two spaces", (row) => row.join("  ")],
  ["aligned with spaces", (row) => row.map((c) => c.padStart(9)).join(" ")],
  ["tabs", (row) => row.join("\t")],
  ["Markdown", (row) => `| ${row.join(" | ")} |`],
  ["CSV", (row) => row.join(",")],
];

/** One to five columns of numbers, half of the time with a name in front of each row. */
function table(): Row[] {
  const columns = Array.from({ length: 1 + below(5) }, () => oneOf(CELLS));
  const named = below(2) === 0;
  const row = (cells: readonly (() => string)[]) =>
    [...(named ? [() => oneOf(NAMES)] : []), ...cells].map((cell) => cell());
  return [
    row(columns.map(() => () => oneOf(NAMES))),
    ...Array.from({ length: ROWS }, () => row(columns)),
  ];
}

/** What is taken out of random texts like these, and was not in 0.3.2. */
function taken(text: () => string): Hidden[] {
  return Array.from({ length: TABLES }, text).flatMap((typed) =>
    hiddenOnlyBy(typed, detect(typed), detect032(typed)),
  );
}

/** A random table, each row `written` like this. */
const inRows = (written: (row: Row) => string) => () =>
  table().map(written).join("\n");

describe("ordinary tables", { timeout: TIMEOUT_MS }, () => {
  it.each(FORMS)("lose no more than in 0.3.2: %s", (_, written) => {
    const values = taken(inRows(written));
    expect(values.slice(0, 10), `${values.length} values taken`).toEqual([]);
  });

  it("with single spaces, lose only what passes for a card number", () => {
    const SHORTEST_CARD = 13;
    const shorter = taken(inRows((row) => row.join(" "))).filter(
      ({ value }) => value.replace(/\D/g, "").length < SHORTEST_CARD,
    );
    expect(shorter.slice(0, 10), `${shorter.length} values taken`).toEqual([]);
  });
});

describe("order numbers in three parts", () => {
  it.each([
    ["112-3456789-1234567", [3, 7, 7]],
    ["2026-123456-1234567", [4, 6, 7]],
  ])("lose no more than in 0.3.2: %s", (_, parts) => {
    const values = taken(() => `Order ${parts.map(digits).join("-")} shipped`);
    expect(values.slice(0, 10), `${values.length} values taken`).toEqual([]);
  });
});
