import { labelled } from "../labelled.js";
import { GAP, GAP_OR_SLASH, OWN_WORD } from "../pieces.js";
import type { Rule } from "../rule.js";

/**
 * NANP phone number, by what marks it as one. Every branch ends at `(?!\d)`, so a
 * number glued to its extension (`415-555-0132x12`) is still hidden, while the
 * middle of a longer digit run never is.
 *
 * - Parentheses: `(415) 555-0132`, `(415)5550132`, with an optional `+1`/`1` that
 *   may be glued on. The parentheses already mark the area code, so any digits do;
 *   v0.2.2 matched `(123) 456-7890` and `(415) 155-0132` too.
 * - `+1`: `+14155550132`, `+1 415-5550132`. Again any digits do.
 * - Two gaps: `415-555-0132`, `415 - 555 - 0132`, `1-415-555-0132`. Nothing else
 *   marks these, so the area and exchange codes must start `2-9` (the NANP rule),
 *   which stops dotted decimals, IPs and version strings from reading as phones.
 * - One dash: `415-5550132`. Not a dot, because `628.3185307` is a decimal, and not a
 *   space, because `450 3200000` is two columns of a table. Not when more digits follow
 *   another dash, because `302-2345678-1234567` is an order. And not after a letter,
 *   because ids look like that: `a752-6340628fabcd`.
 *
 * A bare `4155550132` is indistinguishable from an order or reference number. It
 * takes a label: see `PHONE_LABEL`.
 */
const PHONE_GAP = String.raw`(?:\p{Zs}\p{Pd}\p{Zs}|${GAP})`;
const PHONE_RE = new RegExp(
  [
    String.raw`(?:(?<!\d)\+?1${GAP}?)?\(\d{3}\)(?:\s|${GAP}){0,3}\d{3}${GAP}{0,3}\d{4}(?!\d)`,
    String.raw`(?<!\d)\+1${GAP}{0,3}\d{3}${GAP}{0,3}\d{3}${GAP}{0,3}\d{4}(?!\d)`,
    String.raw`(?<!\d)(?:\+?1${PHONE_GAP})?[2-9]\d{2}${PHONE_GAP}[2-9]\d{2}${PHONE_GAP}\d{4}(?!\d)`,
    String.raw`${OWN_WORD}[2-9]\d{2}\p{Pd}[2-9]\d{6}(?!\d|\p{Pd}\d)`,
  ].join("|"),
  "gu",
);

/**
 * A phone number of any other country, written with its `+`: `+44 20 7946 0958`,
 * `+442079460958`, `+44 (0)20 7946 0958`, `+49 30/1234567`. Without the `+`, the
 * national formats of 200 countries look like any other number.
 */
const PHONE_ABROAD_RE = new RegExp(
  String.raw`(?<!\d)\+(?:7|[2-9]\d{1,2})${GAP_OR_SLASH}?(?:\(\d{1,4}\)${GAP_OR_SLASH}?)?\d(?:${GAP_OR_SLASH}?\d){6,11}(?!\d)`,
  "gu",
);

/** "iPhone 15" is a product, and `"mobile": 1500000` counts visitors. */
const PHONE_LABEL = String.raw`(?<!i)phone|${OWN_WORD}(?:ph|tel|mob(?:ile)?(?!\W{1,4}\d{7}(?!\d))|cell|fax)`;
const PHONE_NUMBER = String.raw`(?:\(\d{1,5}\)${GAP}{0,2})?(?:\d{7,15}(?!\p{Pd}?\d)|\d(?:${GAP_OR_SLASH}?\d){6,14}(?!\d))`;

/** People also say "call 12" and "text 7", so after these a number needs its area code. */
const CALL_LABEL = String.raw`${OWN_WORD}(?:call|text|reach)(?:\s(?:me|us))?(?:\s(?:at|on))?`;
const FULL_PHONE_NUMBER = String.raw`\d{10,15}(?!\d)`;

export const PHONE_RULES: readonly Rule[] = [
  { type: "PHONE", re: PHONE_RE },
  { type: "PHONE", re: PHONE_ABROAD_RE },
  { type: "PHONE", re: labelled(PHONE_LABEL, PHONE_NUMBER) },
  { type: "PHONE", re: labelled(CALL_LABEL, FULL_PHONE_NUMBER) },
];
