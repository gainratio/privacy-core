import { cardEnd, luhnValid } from "../checksums.js";
import { labelled } from "../labelled.js";
import { DASHES, gap } from "../pieces.js";
import type { Rule } from "../rule.js";

/**
 * The groups of digits on a card, with `first` as the gap behind the first group and `next`
 * as all the others:
 *
 * - fours, `4111 1111 1111 1111`, with a short last group for 13 to 15 digits
 *   (`4222 2222 2222 2`) or a fifth one for 17 to 19;
 * - 4-6-5 and 4-6-4, `3782 822463 10005`, as on Amex and Diners cards.
 */
const cardGroups = (first: string, next = first) =>
  String.raw`\d{4}${first}(?:\d{4}${next}\d{4}${next}(?:\d{4}(?:${next}\d{1,3})?|\d{1,3})|\d{6}${next}\d{4,5})(?!\d)`;

/**
 * Card numbers start with 3 to 6, or with 22 to 27 on newer Mastercards. That keeps rows of
 * years out. `CARD_LOOSE_RE` takes any start, but only with single spaces or hyphens.
 */
const CARD_START = "(?=[3-6]|2[2-7])";

/**
 * A card number in one piece or in its groups. Between the groups there can be a space, or
 * a dot, slash, underscore or dash with or without spaces around it, the same every time
 * (`\1`). A word may touch the card (`Visa4111…`, `…1111exp12/27`), but not one that
 * already has a digit in it: that is a hash or a part number. Every quantifier is bounded,
 * so the pattern is linear.
 */
const CARD_RE = new RegExp(
  String.raw`${CARD_START}(?<!\d[A-Za-z_]*)(?:\d{13,19}(?!\d)|${cardGroups(`(${gap()})`, "\\1")})`,
  "gu",
);

/**
 * The v0.2.2 card recognizer, kept beside `CARD_RE`: 13-19 digits with an
 * optional space or hyphen between any two. (v0.2.2 wrote it
 * `(?:\d[ -]?){13,19}`, which could also swallow ONE trailing separator; ending
 * on a digit covers exactly the same digits without eating the space after a
 * card.) It is what redacts every layout `CARD_RE` does not name — mixed
 * separators, 8-8, 4-12, 6-10, 6-13, 4-3-3-3, 4-4-4-7 — which v0.2.2 always
 * redacted. Its looseness (gluing a neighbour's digits onto a card) is harmless
 * now: overlapping spans merge into their union, so a chance Luhn-valid glue can
 * only widen what is redacted.
 */
const CARD_LOOSE_RE = /\b(?:\d[ -]?){12,18}\d\b/g;

/**
 * The same from every later digit: `Order 7 4111 1111-1111 1111`. Right after a dash only
 * if the card is in one piece or begins with a group of four. Else it is the end of an
 * order number, like the last 14 digits of `112-3456789-1234567`.
 */
const CARD_LATER_RE =
  /(?:(?<!\d-)|(?=\d{4}\b|\d{13}))\b(?:\d[ -]?){12,18}\d\b/g;

/** After one of these it is a card, whatever stands between the groups. */
const CARD_LABEL = String.raw`card|visa|amex|american\sexpress|maestro|discover|diners(?:\sclub)?`;
const LABELLED_CARD_RE = labelled(
  CARD_LABEL,
  cardGroups(String.raw`[^\p{L}\p{N}]{1,4}`),
);

/**
 * A card that is spread out: tabs or wide gaps between the groups, or the end of a line in
 * one of them. Rows of a table look just like that, so a word has to stand right in front
 * of it, or nothing at all. Numbers on three lines and more are a column of a table.
 */
const AFTER_A_WORD = String.raw`(?<=(?:^|(?<!\\)\p{L})[^\p{L}\p{N}\s]{0,3}\p{Zs}?[^\p{L}\p{N}\s]{0,3})`;
const ON_TWO_LINES = String.raw`(?<![\r\n][^\p{L}\r\n]+[\r\n]+[^\p{L}\r\n]+)`;
const CARD_SPREAD_OUT_RE = new RegExp(
  `${CARD_START}${AFTER_A_WORD}${cardGroups(String.raw`[\s>${DASHES}]{1,6}`)}${ON_TWO_LINES}`,
  "gu",
);

/** Another number may stand right behind a card: `4111 1111 1111 1111 12/27`. */
const CARD = { type: "CARD", accept: luhnValid, shorter: cardEnd } as const;

export const CARD_RULES: readonly Rule[] = [
  { ...CARD, re: CARD_RE, scan: "every-start" },
  { type: "CARD", re: CARD_LOOSE_RE, accept: luhnValid },
  { ...CARD, re: CARD_LATER_RE, scan: "every-start" },
  { ...CARD, re: CARD_SPREAD_OUT_RE },
  { ...CARD, re: LABELLED_CARD_RE },
];
