import { ssnValid } from "../checksums.js";
import { labelled } from "../labelled.js";
import { DASHES, LINE_BREAK, NINE_DIGITS, OWN_WORD } from "../pieces.js";
import type { Rule } from "../rule.js";

const TAX_ID_LABEL = String.raw`ssn|itin|${OWN_WORD}tin|tax(?:payer)?[\s_-]?id(?:entification)?|social[\s_-]?security`;

/**
 * US SSN / ITIN written with separators: `123-45-6789`, `123 45 6789`, and the
 * same shape with any ONE consistent separator — a dot, a slash, an underscore, any
 * whitespace (NBSP included), or any Unicode dash, which may have spaces around it. The
 * back-reference `\1` makes the second separator repeat the first, so a mixed
 * `123-45.6789` is not taken. A line may end after a dash, but not at a space: then it
 * could be two rows of a table. A word may touch the number (`SSN123-45-6789`); another
 * digit may not.
 *
 * Deliberately NOT gated on `ssnValid`. v0.2.2 redacted every dashed
 * `ddd-dd-dddd`, and the SSA issuance rules would drop real identifiers written
 * in exactly this shape: ITINs (area `9xx`, e.g. `912-70-1234`) are live
 * taxpayer IDs, and a `666-…`/`000-…`/`…-00-…` value typed with SSN
 * separators is still an identifier far more often than it is anything else.
 * The separators are what make the shape specific enough on their own.
 */
const SSN_SEPARATED_RE = new RegExp(
  String.raw`(?<!\d)\d{3}(?:([\s./_]|\p{Zs}?[${DASHES}]\p{Zs}?)\d{2}\1|\p{Pd}\d{2}\p{Pd}${LINE_BREAK}|\p{Pd}${LINE_BREAK}\d{2}\p{Pd})\d{4}(?!\d)`,
  "gu",
);

/**
 * US SSN written as a bare 9-digit run: `123456789`. Gated on `ssnValid` (SSA
 * issuance rules): an unseparated 9-digit run is otherwise indistinguishable
 * from an ABA routing number (`021000021` — group `00`) or an order number, so
 * only structurally issuable SSNs are taken.
 */
const SSN_BARE_RE = /\b\d{9}\b/g;

export const SSN_RULES: readonly Rule[] = [
  { type: "SSN", re: labelled(TAX_ID_LABEL, NINE_DIGITS) },
  { type: "SSN", re: SSN_SEPARATED_RE },
  { type: "SSN", re: SSN_BARE_RE, accept: ssnValid },
];
