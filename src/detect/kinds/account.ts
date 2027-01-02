import { labelled } from "../labelled.js";
import { ANY_GAP, OWN_WORD } from "../pieces.js";
import type { Rule } from "../rule.js";

/** "Total accounts" and "took into account" count things; they are not labels. */
const ACCOUNT_LABEL = String.raw`(?<!into\s)account|${OWN_WORD}(?:acct|acc|a/c)`;

/**
 * 6 to 17 digits in a row, or 6 to 24 in groups, with up to three letters on either
 * end (`X12-345678`). More letters than that are the next word, stuck to the number:
 * `000123456789Statement`. Five or fewer digits could be a year or an amount. After eight
 * in a row a space ends the number: in `000123456789 12 items` the 12 is not part of
 * it. Eighteen or more in a row is not a bank account.
 */
const ACCOUNT_NUMBER = String.raw`[A-Z]{0,3}(?!\d{18})(?:\d{8,17}(?!\p{Pd}?\d)|\d(?:${ANY_GAP}\d){5,23}(?!\d))(?:[A-Z]{1,3}(?![A-Z]))?`;

export const ACCOUNT_RULES: readonly Rule[] = [
  { type: "ACCOUNT", re: labelled(ACCOUNT_LABEL, ACCOUNT_NUMBER) },
];
