import { DASHES } from "./pieces.js";

const NUMBER_WORD = "numbers?|num|nr|nos?|id";
/** What says that a number follows: `Account: 1234`, `Account no. 1234`, `Acct 1234`. */
const NUMBER_FOLLOWS = String.raw`(?<=(?:[:#=]|${NUMBER_WORD}|is|ssn|itin|acct|tel)[^\p{L}\p{N}]*)`;
const NO_MORE_GROUPS = String.raw`(?![./${DASHES}]?\d)`;
/** `1250.25`, `0.921345`. `Account number: 123456.78` starts with a six-digit account. */
const DECIMAL = String.raw`(?:0|[1-9]\d{0,4})\.\d+${NO_MORE_GROUPS}`;
/** A number as tables have them: `4500`, `1500000`, `125025.50`. */
const COUNT = String.raw`[1-9]\d{0,6}(?:\.\d+)?${NO_MORE_GROUPS}`;

/**
 * A number that is private because of the word in front of it: `Account number:
 * 000123456789`, `acct # 000123456789`, `accountNumber=000123456789`. "Number" or
 * "no.", the word "is", and any marks, spaces and line breaks may stand in between.
 * Another word or the end of a sentence may not: that number belongs to something
 * else. Only the named `value` is hidden.
 *
 * An account and a phone also cost money: `Savings account 4500 3200` is a row of a table.
 * And `Acc`, `pH` and `Tin` can stand over a column. So a plain `COUNT` needs something
 * that says a number follows. A `DECIMAL` is never that number.
 *
 * Linear: a run of marks is read twice at most, from the label before it and back from
 * the digit behind it, because a label is made of letters and a mark never is.
 */
export function labelled(label: string, value: string): RegExp {
  // `Account number,000123456789` is a line of a CSV file, so a comma with no space
  // after it counts as a mark. A letter after a backslash is a written-out line break,
  // `\n`, and not the first one of the value.
  const mark = String.raw`(?:[^\p{L}\p{N}.,;!?]|,(?!\p{Zs}))`;
  const numberWord = String.raw`(?:[\s_.-]{0,2}(?:${NUMBER_WORD})\.?)?`;
  return new RegExp(
    String.raw`(?:${label})\.?${numberWord}${mark}*?(?:is${mark}+?)?(?<!\\)(?!${DECIMAL})(?:(?!${COUNT})|(?=\d)${NUMBER_FOLLOWS})(?<value>${value})`,
    "giu",
  );
}
