/** Every dash, and the minus sign, for use between `[` and `]`. */
export const DASHES = String.raw`\p{Pd}\u2212`;

/** What people put between the groups of one number, for use between `[` and `]`. */
const MARKS = String.raw`./_\u00b7${DASHES}`;

/** With a space behind it, a full stop ends a sentence or a list number: `1. 415-555-0132`. */
const NO_FULL_STOP = String.raw`(?!\.+\s)`;

/**
 * The gap between two groups of a number: a space, or one of the `marks` with or without a
 * space on each side.
 */
export const gap = (marks: string = MARKS) =>
  String.raw`${NO_FULL_STOP}(?:\p{Zs}|\p{Zs}?[${marks}]\p{Zs}?)`;

/** `4,500` or `450.00`, and not two groups of a number like `01 23.45.67.89`. */
const AMOUNT = String.raw`\d+(?:,\d|\.\d\d(?![.\d]))`;

/**
 * The gap when something says that it is one number: a label, a `+` or the country of an
 * IBAN. Then it can be up to three marks, or nothing. But an amount is not the next group.
 */
const anyGap = (space: string) =>
  String.raw`${NO_FULL_STOP}(?!\p{Zs}+${AMOUNT})[${space}${MARKS}]{0,3}`;
export const ANY_GAP = anyGap(String.raw`\p{Zs}`);
/** The same when the number of digits is known. Then a line may end in the gap, too. */
export const ANY_GAP_OR_LINE_END = anyGap(String.raw`\s`);

/** A short label is a word of its own. `acc` is in many a commit hash: `5f095acc7219`. */
export const OWN_WORD = String.raw`(?<![\p{L}\d])`;

/** Nine digits, however they are grouped: an SSN, an ITIN or a routing number. */
export const NINE_DIGITS = String.raw`\d(?:${ANY_GAP_OR_LINE_END}\d){8}(?!\d)`;
