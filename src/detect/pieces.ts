/** Every dash, and the minus sign, for use between `[` and `]`. */
export const DASHES = String.raw`\p{Pd}\u2212`;
/** What people put between the groups of one number: a space, a dot or any dash. */
export const GAP = String.raw`[\p{Zs}.${DASHES}]`;
export const GAP_OR_SLASH = String.raw`[\p{Zs}./${DASHES}]`;
/** Where a mail program broke a long line. In a reply the next one starts with `>`. */
export const LINE_BREAK = String.raw`[\r\n]{1,4}(?:>\p{Zs}?){0,2}`;

/** A short label is a word of its own. `acc` is in many a commit hash: `5f095acc7219`. */
export const OWN_WORD = String.raw`(?<![\p{L}\d])`;

/** Nine digits, however they are grouped: an SSN, an ITIN or a routing number. */
export const NINE_DIGITS = String.raw`\d(?:[\s./_${DASHES}]{0,3}\d){8}(?!\d)`;
