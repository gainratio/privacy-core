import type { Rule } from "../rule.js";

/**
 * An amount of money: `$1,482.10`, `$1500`, `$.99`, `€85K`, `$1.5 million`, `$50-100`,
 * `USD 1,500`, and with the currency last, `1,500 USD`, `1500 dollars`, `50 €`. It is
 * read to its last digit, so no `.5 million` and no `-100` is left behind. A letter only
 * counts as "thousand" or "million" when it touches the number, so `$5 T-shirts` stays.
 *
 * Much of the world puts a space between the thousands, `EUR 30 000`, and Switzerland an
 * apostrophe. But `$45 320` is a price and the next column of a table, and so is
 * `$45.50,3` in a CSV file.
 */
const COMMAS = String.raw`,'\u2019\u066b\u066c`;
const SPACED_NUMBER = String.raw`\d{1,3}(?:\p{Zs}\d{3}){1,4}(?!\d)`;
const NUMBER = String.raw`(?:${SPACED_NUMBER}[.${COMMAS}]\d+|(?<!\$\p{Zs}?)${SPACED_NUMBER}|\.?\d+(?:[${COMMAS}]\d+|\.\d{3}(?!\d))*(?:\.\d+)?)`;
const MAGNITUDE = String.raw`(?:(?:\p{Zs}?(?:thousand|million|billion|trillion|mn|bn)|[kmbt])(?!\p{L}))?`;
const TO_NUMBER = String.raw`(?:\p{Pd}${NUMBER})?${MAGNITUDE}`;
const CURRENCY_CODE = "(?:USD|EUR|GBP)";
const AMOUNT_RE = new RegExp(
  [
    String.raw`(?:\p{Sc}|(?<!\p{L})${CURRENCY_CODE})\p{Zs}*${NUMBER}${TO_NUMBER}`,
    // In "3 €5 notes" the sign belongs to the 5.
    String.raw`(?<!\d[.${COMMAS}]?)${NUMBER}${TO_NUMBER}[\p{Zs}-]?(?:(?:${CURRENCY_CODE}|dollars?|euros?)(?!\p{L})|€(?!\d))`,
  ].join("|"),
  "giu",
);

export const AMOUNT_RULES: readonly Rule[] = [
  { type: "AMOUNT", re: AMOUNT_RE },
];
