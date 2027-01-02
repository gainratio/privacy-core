const isDigit = (code: number) => code >= 48 && code <= 57;

/** A payment card number has 13 to 19 digits. */
const FEWEST_CARD_DIGITS = 13;
const MOST_CARD_DIGITS = 19;

/** The Luhn check counts every second digit, from the last one back, like this. */
const doubled = (digit: number) => (digit > 4 ? digit * 2 - 9 : digit * 2);

/**
 * Where the longest card number at the start of `text` ends, if one begins there: 13 to 19
 * digits that pass the Luhn check, with anything in between, and no digit right behind.
 *
 * One more digit swaps which of the others are doubled. So two sums are kept, one for a
 * number that ends here and one for a number that goes on, and one pass is enough. Testing
 * every length from scratch took seconds on a long list of single digits.
 */
export function cardEnd(text: string): number | undefined {
  let longest: number | undefined;
  let digits = 0;
  let endsHere = 0;
  let goesOn = 0;
  for (let i = 0; i < text.length && digits < MOST_CARD_DIGITS; i++) {
    const code = text.charCodeAt(i);
    if (!isDigit(code)) continue;
    const digit = code - 48;
    [endsHere, goesOn] = [goesOn + digit, endsHere + doubled(digit)];
    digits++;
    const valid = digits >= FEWEST_CARD_DIGITS && endsHere % 10 === 0;
    if (valid && !isDigit(text.charCodeAt(i + 1))) longest = i + 1;
  }
  return longest;
}

/** Whether `text` is one card number, from its first digit to its last. */
export const luhnValid = (text: string): boolean =>
  cardEnd(text) === text.length;

/**
 * SSA issuance rules for a US SSN candidate (separators are stripped first).
 *
 * Area `000`, `666` and `900-999`, group `00`, and serial `0000` were never
 * issued. Requiring a structurally issuable number is what makes the *unseparated*
 * `123456789` form safe to recognize: it rejects the bare 9-digit runs that are
 * something else, most usefully ABA routing numbers (`021000021` — group `00`).
 */
export function ssnValid(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 9) return false;
  const area = d.slice(0, 3);
  if (area === "000" || area === "666" || area.startsWith("9")) return false;
  return d.slice(3, 5) !== "00" && d.slice(5) !== "0000";
}

/** An IBAN has 15 to 34 letters and digits. */
export const SHORTEST_IBAN = 15;
export const LONGEST_IBAN = 34;
/** It begins with two letters for the country and two check digits. */
export const IBAN_HEAD = 4;

const IBAN_SHAPE = /^[A-Z]{2}\d{2}[A-Z0-9]+$/;

/**
 * The mod-97 check reads an IBAN as one long number, in which a letter is two digits
 * (`A` = 10 … `Z` = 35). This adds the next character to it. The remainder is taken only
 * past 1e12, far below 2^53, so no long number is ever built.
 */
function withNext(value: number, code: number): number {
  const next = code >= 65 ? value * 100 + code - 55 : value * 10 + code - 48;
  return next >= 1e12 ? next % 97 : next;
}

/** The check itself, for the `value` of all that follows the head. The head comes last. */
function passesMod97(value: number, iban: string): boolean {
  let whole = value;
  for (let i = 0; i < IBAN_HEAD; i++) {
    whole = withNext(whole, iban.charCodeAt(i));
  }
  return whole % 97 === 1;
}

/** Whether `raw` passes the ISO 13616 check, in any case and with anything in between. */
export function ibanValid(raw: string): boolean {
  const iban = raw.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!IBAN_SHAPE.test(iban)) return false;
  let value = 0;
  for (let i = IBAN_HEAD; i < iban.length; i++) {
    value = withNext(value, iban.charCodeAt(i));
  }
  return passesMod97(value, iban);
}

/** For a `text` of `[A-Z0-9]` and white space. No white space has a code from 48 to 90. */
const inWord = (code: number) => code >= 48 && code <= 90;

/**
 * Where the longest IBAN at the start of `text` ends, if one begins there. It closes a word,
 * passes mod-97 and is as long as IBANs from its country are. Any length will do for a
 * country that isn't in `IBAN_LENGTHS`, such as MA, NC or PF.
 *
 * One pass: each character is added once, and at the end of a word the head goes onto a
 * copy. So IBAN-shaped input costs one pass per start, however many groups it has.
 */
export function ibanEnd(text: string): number | undefined {
  const registered = IBAN_LENGTHS[text.slice(0, 2)];
  const fewest = registered ?? SHORTEST_IBAN;
  const most = registered ?? LONGEST_IBAN;
  let longest: number | undefined;
  let value = 0;
  let characters = IBAN_HEAD;
  for (let i = IBAN_HEAD; i < text.length && characters < most; i++) {
    const code = text.charCodeAt(i);
    if (!inWord(code)) continue;
    value = withNext(value, code);
    characters++;
    const closes = characters >= fewest && !inWord(text.charCodeAt(i + 1));
    if (closes && passesMod97(value, text)) longest = i + 1;
  }
  return longest;
}

/**
 * IBAN length per country for the 89 countries in the ISO 13616 / SWIFT IBAN
 * registry: an IBAN from one of them always has exactly this many characters,
 * spaces excluded. Deliberately registry-only: codes some banks issue outside
 * it (MA, NC, PF, …) have no single agreed length, so the IBAN retry treats a
 * country missing here as "any length from 15" rather than guessing one.
 */
export const IBAN_LENGTHS: Readonly<Record<string, number>> = {
  AD: 24,
  AE: 23,
  AL: 28,
  AT: 20,
  AZ: 28,
  BA: 20,
  BE: 16,
  BG: 22,
  BH: 22,
  BI: 27,
  BR: 29,
  BY: 28,
  CH: 21,
  CR: 22,
  CY: 28,
  CZ: 24,
  DE: 22,
  DJ: 27,
  DK: 18,
  DO: 28,
  EE: 20,
  EG: 29,
  ES: 24,
  FI: 18,
  FK: 18,
  FO: 18,
  FR: 27,
  GB: 22,
  GE: 22,
  GI: 23,
  GL: 18,
  GR: 27,
  GT: 28,
  HN: 28,
  HR: 21,
  HU: 28,
  IE: 22,
  IL: 23,
  IQ: 23,
  IS: 26,
  IT: 27,
  JO: 30,
  KW: 30,
  KZ: 20,
  LB: 28,
  LC: 32,
  LI: 21,
  LT: 20,
  LU: 20,
  LV: 21,
  LY: 25,
  MC: 27,
  MD: 24,
  ME: 22,
  MK: 19,
  MN: 20,
  MR: 27,
  MT: 31,
  MU: 30,
  NI: 28,
  NL: 18,
  NO: 15,
  OM: 23,
  PK: 24,
  PL: 28,
  PS: 29,
  PT: 25,
  QA: 29,
  RO: 24,
  RS: 22,
  RU: 33,
  SA: 24,
  SC: 31,
  SD: 18,
  SE: 24,
  SI: 19,
  SK: 24,
  SM: 27,
  SO: 23,
  ST: 25,
  SV: 28,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  VA: 22,
  VG: 24,
  XK: 20,
  YE: 30,
};
