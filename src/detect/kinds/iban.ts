import {
  IBAN_HEAD,
  IBAN_LENGTHS,
  ibanEnd,
  ibanValid,
  LONGEST_IBAN,
  SHORTEST_IBAN,
} from "../checksums.js";
import { ANY_GAP } from "../pieces.js";
import type { Rule } from "../rule.js";

/**
 * An IBAN as it is printed: in capital letters, with at most one space between any two.
 *
 * Each character after the head is ONE unit with an optional space in front of it, so no
 * nested quantifier can read a long run in many ways. The earlier
 * `(?:\s?[A-Z0-9]{2,4})+` could, and froze the thread.
 */
const IBAN_IN_PRINT_RE = new RegExp(
  String.raw`\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){${SHORTEST_IBAN - IBAN_HEAD},${LONGEST_IBAN - IBAN_HEAD}}\b`,
  "g",
);

/**
 * An IBAN in small letters, with dots, dashes or wide gaps, or with a word stuck to it:
 * IBAN in front, or any word behind. English text in any case can look like one (`it26
 * people came to see us`), so here the country has to be in the registry and its length
 * has to be right before mod-97 is even tried.
 *
 * Countries with the same length share one branch. A branch for each of the 89 would take
 * five times as long to compile, and the first redaction waits for that.
 *
 * The look at the first four characters is for older versions of Safari's engine. The one
 * in Bun 1.3.5 tries all the countries at every word without it.
 */
const IBAN_OF_ANY_COUNTRY = [...new Set(Object.values(IBAN_LENGTHS))]
  .map((length) => {
    const countries = Object.keys(IBAN_LENGTHS).filter(
      (country) => IBAN_LENGTHS[country] === length,
    );
    const rest = length - IBAN_HEAD;
    return String.raw`(?:${countries.join("|")})${ANY_GAP}\d{2}(?:${ANY_GAP}[A-Z0-9]){${rest}}`;
  })
  .join("|");
const IBAN_ANY_STYLE_RE = new RegExp(
  String.raw`(?=[A-Z]{2}${ANY_GAP}\d{2})(?:(?<![A-Z0-9])|(?<=IBAN))(?:${IBAN_OF_ANY_COUNTRY})(?!\d)`,
  "giu",
);

/**
 * For the rule above, mod-97 isn't enough: one in 97 sentences that get this far passes it,
 * like `is 17 minutes from the harbor to`. But an IBAN is mostly digits.
 */
function validAndMostlyDigits(iban: string): boolean {
  const digits = iban.replace(/\D/g, "");
  const letters = iban.replace(/[^A-Z]/gi, "");
  return digits.length >= letters.length && ibanValid(iban);
}

export const IBAN_RULES: readonly Rule[] = [
  {
    type: "IBAN",
    re: IBAN_IN_PRINT_RE,
    accept: ibanValid,
    scan: "every-start",
    shorter: ibanEnd,
  },
  {
    type: "IBAN",
    re: IBAN_ANY_STYLE_RE,
    accept: validAndMostlyDigits,
    scan: "every-start",
  },
];
