import type { Rule } from "../rule.js";

/**
 * A full date: a day, a month and a year.
 *
 * - `1/14/2026`: any digits, as `01/14/2026` always could.
 * - `01/14/26`: the day and month have to be real, because `24/30/60` are frame rates.
 *   `UTF-8/16/32`, `int8/16/32` and `8/16/32-bit` are left alone too.
 * - `01-14-2026`, `14.01.2026`, `2026-01-14`: real ones again, and not joined to
 *   anything, which is how versions, part numbers, file names and web addresses look.
 *   `2026-01-14T10:00:00Z` is left: a machine wrote it, and logs are full of them.
 */
const DAY = "(?:0?[1-9]|[12][0-9]|3[01])";
const MONTH = "(?:0?[1-9]|1[0-2])";
const YEAR = "(?:19|20)[0-9]{2}";
const DATE_RE = new RegExp(
  [
    String.raw`(?<!\d)\d{1,2}/\d{1,2}/\d{4}(?!\d)`,
    String.raw`(?<!\d[/.]?|\p{L}|utf-)(?:${MONTH}/${DAY}|${DAY}/${MONTH})/\d{2}(?![/.]?\d|[\s-]?bit)`,
    String.raw`(?<![\p{L}\d][-./]?)(?:${DAY}([-.])${DAY}\1${YEAR}|${YEAR}-${MONTH}-${DAY})(?![-./]?\d|T\d)`,
  ].join("|"),
  "giu",
);

/** The same with the month as a word: `Jan 14, 2026`, `14th of January 2026`, `14-Jan-26`. */
const MONTH_NAME =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY_TH = `${DAY}(?:st|nd|rd|th)?`;
const DATE_IN_WORDS_RE = new RegExp(
  String.raw`(?<![\p{L}\d])(?:${MONTH_NAME}\.?\s+${DAY_TH},?\s+${YEAR}|${DAY_TH}(?:\s+of)?[\s-]+${MONTH_NAME}\.?,?[\s-]+${YEAR}|${DAY}-${MONTH_NAME}-\d{2})(?!\d)`,
  "giu",
);

export const DATE_RULES: readonly Rule[] = [
  { type: "DATE", re: DATE_RE },
  { type: "DATE", re: DATE_IN_WORDS_RE },
];
