import { IBAN_LENGTHS, ibanValid } from "../checksums.js";
import { ANY_GAP } from "../pieces.js";
import type { Rule } from "../rule.js";

/**
 * Where the longest IBAN at the start of a rejected `match` ends, if there is one: it
 * closes a word and passes mod-97 — at the country's registered ISO 13616
 * length when the country is in `IBAN_LENGTHS`, or at any length from the
 * 15-character minimum when it is not (bank-issued codes such as MA, NC or PF
 * are outside the registry).
 *
 * A match holds only `[A-Z0-9]` and the whitespace the pattern's `\s?`
 * accepts — ASCII controls/space below `0`, and NBSP and the Unicode spaces
 * above `Z` — so "not alphanumeric" is exactly "whitespace", and tab- or
 * NBSP-grouped IBANs are counted right.
 *
 * One linear pass: the BBAN's remainder is folded as the scan advances and the
 * country code + check digits (which mod-97 reads last) are folded onto a copy
 * at each word end, so every prefix costs O(1). Hostile IBAN-shaped input
 * costs one pass per start, however many groups it has.
 */
function shorterIban(match: string): number | undefined {
  const registered = IBAN_LENGTHS[match.slice(0, 2)];
  const most = registered ?? 34;
  let longest: number | undefined;
  let value = 0;
  let characters = 4;
  for (let i = 4; i < match.length - 1 && characters < most; i++) {
    const code = match.charCodeAt(i);
    if (code < 48 || code > 90) continue; // whitespace (see above)
    value = foldIban(value, code);
    characters++;
    const next = match.charCodeAt(i + 1);
    const closes = next < 48 || next > 90;
    if (
      closes &&
      fitsIban(characters, registered) &&
      withCountry(value, match)
    ) {
      longest = i + 1;
    }
  }
  return longest;
}

/** Fold one IBAN character (A=10 … Z=35), reducing only past 1e12 (< 2^53). */
function foldIban(value: number, code: number): number {
  const next = code >= 65 ? value * 100 + code - 55 : value * 10 + code - 48;
  return next >= 1e12 ? next % 97 : next;
}

/** The registered length for a registry country; 15+ for any other. */
function fitsIban(characters: number, registered: number | undefined): boolean {
  return registered === undefined
    ? characters >= 15
    : characters === registered;
}

/** Whether a folded BBAN prefix passes mod-97 once the country part is appended. */
function withCountry(value: number, match: string): boolean {
  // Reduce first: four more folds multiply by up to 1e6, and 97e6 << 2^53.
  let check = value % 97;
  for (let k = 0; k < 4; k++) check = foldIban(check, match.charCodeAt(k));
  return check % 97 === 1;
}

/**
 * An IBAN in small letters, with dots, dashes or wide gaps, or stuck to the word
 * IBAN. English text in any case can look like one (`it26 people came to see us`),
 * so here the country has to be in the registry and its length has to be right
 * before mod-97 is even tried.
 *
 * The look at the first four characters is for older versions of Safari's engine. The one
 * in Bun 1.3.5 tries all 89 countries at every word without it.
 */
const IBAN_OF_ANY_COUNTRY = Object.entries(IBAN_LENGTHS)
  .map(([country, length]) => {
    const rest = length - 4; // the country's two letters and two check digits
    return String.raw`${country}${ANY_GAP}\d{2}(?:${ANY_GAP}[A-Z0-9]){${rest}}`;
  })
  .join("|");
const IBAN_ANY_STYLE_RE = new RegExp(
  String.raw`(?=[A-Z]{2}${ANY_GAP}\d{2})(?:(?<![A-Z0-9])|(?<=IBAN))(?:${IBAN_OF_ANY_COUNTRY})(?![A-Z0-9])`,
  "giu",
);

/**
 * For the rule above, mod-97 isn't enough: one in 97 sentences that get this far passes it,
 * like `is 17 minutes from the harbor to`. But an IBAN is mostly digits.
 */
function validAndMostlyDigits(iban: string): boolean {
  const count = (kind: RegExp) => iban.match(kind)?.length ?? 0;
  return count(/\d/g) >= count(/[A-Z]/gi) && ibanValid(iban);
}

export const IBAN_RULES: readonly Rule[] = [
  {
    // Linear, ReDoS-safe recognizer. An IBAN is 2 letters + 2 check digits +
    // 11-30 BBAN characters (grouped in fours in print). Each remaining unit is
    // ONE alphanumeric optionally preceded by a single space (`\s?[A-Z0-9]`), so
    // there is no nested quantifier for a hostile run to backtrack across — the
    // earlier `(?:\s?[A-Z0-9]{2,4})+` could partition a run into 2-4 chunks in
    // exponentially many ways and froze the thread. `ibanValid` mod-97-checks
    // the candidate (stripping spaces) before it is accepted.
    type: "IBAN",
    re: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){11,30}\b/g,
    accept: ibanValid,
    scan: "every-start",
    shorter: shorterIban,
  },
  {
    type: "IBAN",
    re: IBAN_ANY_STYLE_RE,
    accept: validAndMostlyDigits,
    scan: "every-start",
  },
];
