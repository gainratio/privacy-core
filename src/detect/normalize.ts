/** `！` to `～`: the ASCII characters once more, in the same order, this far up. */
const FULL_WIDTH = /[\uff01-\uff5e]/g;
const FULL_WIDTH_OFFSET = 0xfee0;

/** A digit from any other script that takes one character, like `٤` and `४`. */
const OTHER_DIGIT = /(?![0-9\u{10000}-\u{10ffff}])\p{Nd}/gu;

/** One that nobody sees, like the zero-width spaces that web pages put into long numbers. */
const INVISIBLE = /(?![\u{10000}-\u{10ffff}])\p{Cf}/gu;

/** A line break and a tab as JSON and logs write them: a backslash and a letter. */
const WRITTEN_OUT_BREAK = /\\[nr]/g;
const WRITTEN_OUT_TAB = /\\t/g;

/** Unicode keeps the ten digits of a script together, in order. */
function asciiDigit(digit: string): string {
  const code = digit.charCodeAt(0);
  let zero = code;
  while (/\p{Nd}/u.test(String.fromCharCode(zero - 1))) zero--;
  return String(code - zero);
}

/**
 * The same text in the spelling the rules are written for. They know the digits 0 to 9,
 * and people also type `４２４２` and `٤٢٤٢`. They look at what touches a value, and in
 * `"Refund to\n4242…"` that would be the letter `n`. And they know the gaps people see.
 *
 * Every character becomes exactly one character, so a position here is the same position
 * in the text. That is why digits that take two characters, like `𝟒`, stay as they are.
 */
export function normalized(text: string): string {
  return text
    .replace(FULL_WIDTH, (character) =>
      String.fromCharCode(character.charCodeAt(0) - FULL_WIDTH_OFFSET),
    )
    .replace(OTHER_DIGIT, asciiDigit)
    .replace(INVISIBLE, " ")
    .replace(WRITTEN_OUT_BREAK, "\n\n")
    .replace(WRITTEN_OUT_TAB, "\t\t");
}
