import type { Rule } from "../rule.js";

/**
 * What the name and the domain of an address are made of, for use between `[` and `]`.
 * `\p{Cf}` is a character that nobody sees, such as a zero-width space.
 */
const EMAIL_NAME = String.raw`\p{L}\p{M}\p{N}\p{Cf}_.+-`;
const EMAIL_DOMAIN = String.raw`\p{L}\p{M}\p{N}\p{Cf}_-`;

/**
 * Email, Unicode-aware. `\w` is ASCII-only in JavaScript, so the previous
 * `\b[\w.+-]+@…` recognizer matched only the ASCII TAIL of an address with an
 * accented local part — `josé.álvarez@example.com` was redacted as
 * `josé.á[EMAIL_1]`, stranding the identifying part on the wire. Unicode
 * property escapes under the `u` flag cover every script, on both sides of the
 * `@` (so IDN domains match too).
 *
 * `\b` is also ASCII-only, so the edges are asserted explicitly instead: a
 * lookbehind stops a match starting mid-address, and the domain must END on an
 * alphanumeric so a sentence's trailing period is not swallowed.
 *
 * Some marks may join two parts of the name (`sean.o'brien@…`, `r&d@…`, `ada#1@…`),
 * never open it, so a quoted address keeps its quotes. Not `/` and `=`: those stand
 * between an address and a path or a setting (`src/icon@2x.png`, `to=ada@…`). Microsoft
 * ends the name of a guest with `#EXT#`; no other name ends with such a mark. Three joins
 * at most: that bounds how often one run is read again, and no run can take the character
 * that ends it (`'`, `@`, `.`), so the pattern is linear.
 */
const EMAIL_RE = new RegExp(
  String.raw`(?<![${EMAIL_NAME}])[${EMAIL_NAME}]+(?:['\u2019&#!$%*~^][${EMAIL_NAME}]+){0,3}(?:#(?:EXT|ext)#)?@[${EMAIL_DOMAIN}]+\.[.${EMAIL_DOMAIN}]*[\p{L}\p{M}\p{N}_]`,
  "gu",
);

/**
 * An address with something else in place of the `@`.
 *
 * - `ada (at) example.com`, `ada[at]example[dot]com`, so that programs don't collect it.
 *   The brackets are needed: "look at the dot product" is the same without them. They
 *   have to be a pair, or `if (at > view.byteLength)` is an address.
 * - `ada%40example.com`, in a web address. `engine%400.3.0` there is a version.
 */
function inBrackets(word: string): string {
  const inside = String.raw`\p{Zs}?${word}\p{Zs}?`;
  return String.raw`\p{Zs}?(?:\(${inside}\)|\[${inside}\]|\{${inside}\}|<${inside}>)\p{Zs}?`;
}
const EMAIL_WITHOUT_AT_RE = new RegExp(
  String.raw`(?<![%${EMAIL_NAME}])[%${EMAIL_NAME}]+(?:${inBrackets("at")}|%40(?!\d+\.\d))[${EMAIL_DOMAIN}]+(?:(?:\.|\p{Zs}dot\p{Zs}|${inBrackets("dot")})[${EMAIL_DOMAIN}]+)+`,
  "giu",
);

export const EMAIL_RULES: readonly Rule[] = [
  { type: "EMAIL", re: EMAIL_RE },
  { type: "EMAIL", re: EMAIL_WITHOUT_AT_RE },
];
