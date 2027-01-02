import { luhnValid } from "../checksums.js";
import { labelled } from "../labelled.js";
import { DASHES } from "../pieces.js";
import type { Rule } from "../rule.js";

/**
 * Payment card number, in the layouts cards are printed and typed in:
 *
 * - unseparated, 13-19 digits: `4111111111111111`;
 * - 4-digit groups: `4111 1111 1111 1111`, a short last group for 13-15 digits
 *   (`4222 2222 2222 2`), or one trailing 1-3 digit group for 17-19;
 * - Amex/Diners 4-6-5 / 4-6-4: `3782 822463 10005`.
 *
 * Between groups there can be a space, or a dot, slash, underscore or dash with or
 * without spaces around it, the same every time (`\1`, `\2`). A word may touch the card
 * (`Visa4111…`, `…1111exp12/27`), but not one that already has a digit in it: that is a
 * hash or a part number.
 *
 * The number has to start the way card numbers do: 3 to 6, or 22 to 27 for newer
 * Mastercards. That keeps rows of years out. `CARD_LOOSE_RE` still takes any start,
 * but only with single spaces or hyphens. Luhn gates every candidate, and every
 * quantifier is bounded, so the pattern is linear.
 */
const CARD_START = "(?=[3-6]|2[2-7])";
const CARD_GAP = String.raw`(?:\p{Zs}|\p{Zs}?[./_\u00b7${DASHES}]\p{Zs}?)`;
const CARD_RE = new RegExp(
  String.raw`${CARD_START}(?<!\d[A-Za-z_]*)(?:\d{13,19}|\d{4}(${CARD_GAP})\d{4}\1\d{4}\1(?:\d{4}(?:\1\d{1,3})?|\d{1,3})|\d{4}(${CARD_GAP})\d{6}\2\d{4,5})(?!\d)`,
  "gu",
);

/**
 * The v0.2.2 card recognizer, kept beside `CARD_RE`: 13-19 digits with an
 * optional space or hyphen between any two. (v0.2.2 wrote it
 * `(?:\d[ -]?){13,19}`, which could also swallow ONE trailing separator; ending
 * on a digit covers exactly the same digits without eating the space after a
 * card.) It is what redacts every
 * layout the print-layout grammar does not name — mixed separators, 8-8, 4-12,
 * 6-10, 6-13, 4-3-3-3, 4-4-4-7 — which v0.2.2 always redacted. Its looseness
 * (gluing a neighbour's digits onto a card) is harmless now: overlapping spans
 * merge into their union, so a chance Luhn-valid glue can only widen what is
 * redacted.
 */
const CARD_LOOSE_RE = /\b(?:\d[ -]?){12,18}\d\b/g;

/**
 * The same from every later digit: `Order 7 4111 1111-1111 1111`. Right after a dash only
 * if the card is in one piece or begins with a group of four. Else it is the end of an
 * order number, like the last 14 digits of `112-3456789-1234567`.
 */
const CARD_LATER_RE =
  /(?:(?<!\d-)|(?=\d{4}\b|\d{13}))\b(?:\d[ -]?){12,18}\d\b/g;

/** The groups on a card, `4111 1111 1111 1111` or `3782 822463 10005`, with any `gap`. */
const cardGroups = (gap: string) =>
  String.raw`\d{4}${gap}(?:\d{4}${gap}\d{4}${gap}\d{4}|\d{6}${gap}\d{4,5})(?!\d)`;

/** After one of these it is a card, whatever stands between the groups. */
const CARD_LABEL = String.raw`card|visa|amex|american\sexpress|maestro|discover|diners(?:\sclub)?`;
const CARD_IN_ANY_GROUPS = cardGroups(String.raw`[^\p{L}\p{N}]{1,4}`);

/**
 * A card that is spread out: tabs or wide gaps between the groups, or the end of a line in
 * one of them. Rows of a table look just like that, so a word has to stand right in front
 * of it, or nothing at all.
 */
const AFTER_A_WORD = String.raw`(?<=(?:^|(?<!\\)\p{L})[^\p{L}\p{N}\s]{0,3}\p{Zs}?[^\p{L}\p{N}\s]{0,3})`;
const CARD_SPREAD_OUT_RE = new RegExp(
  `${CARD_START}${AFTER_A_WORD}${cardGroups(String.raw`[\s>${DASHES}]{1,6}`)}`,
  "gu",
);

/** Numbers on three lines and more are a column of a table. */
function onTwoLines(card: string): boolean {
  return card.split(/[\r\n]+/).length <= 2 && luhnValid(card);
}

/** A Luhn sum counts every second digit, from the last one back, like this. */
const doubled = (digit: number) => (digit > 4 ? digit * 2 - 9 : digit * 2);

/**
 * Where the longest card at the start of a rejected `match` ends, if there is one. It
 * ends at a digit with a separator behind it, so it is never cut out of a longer run
 * of digits. It has a card's 13 digits and passes Luhn.
 *
 * One pass, like `shorterIban`. A further digit moves the doubling along by one, so
 * two sums are kept, one of them for a number that ends here and one for a number that
 * goes on, and each digit swaps them. Testing every prefix from scratch took seconds
 * on a long list of single digits.
 */
function shorterCard(match: string): number | undefined {
  let longest: number | undefined;
  let end = 0;
  let digits = 0;
  let endsHere = 0;
  let goesOn = 0;
  for (let i = 0; i < match.length; i++) {
    const digit = match.charCodeAt(i) - 48;
    if (digit >= 0 && digit <= 9) {
      [endsHere, goesOn] = [goesOn + digit, endsHere + doubled(digit)];
      digits++;
      end = i + 1;
    } else if (digits >= 13 && endsHere % 10 === 0) {
      longest = end;
    }
  }
  return longest;
}

export const CARD_RULES: readonly Rule[] = [
  {
    type: "CARD",
    re: CARD_RE,
    accept: luhnValid,
    scan: "every-start",
    shorter: shorterCard,
  },
  { type: "CARD", re: CARD_LOOSE_RE, accept: luhnValid },
  {
    type: "CARD",
    re: CARD_LATER_RE,
    accept: luhnValid,
    scan: "every-start",
    shorter: shorterCard,
  },
  { type: "CARD", re: CARD_SPREAD_OUT_RE, accept: onTwoLines },
  {
    type: "CARD",
    re: labelled(CARD_LABEL, CARD_IN_ANY_GROUPS),
    accept: luhnValid,
  },
];
