import type { EntityType } from "../types.js";
import { IBAN_LENGTHS, ibanValid, luhnValid, ssnValid } from "./checksums.js";

/** Every dash, and the minus sign, for use between `[` and `]`. */
const DASHES = String.raw`\p{Pd}\u2212`;
/** What people put between the groups of one number: a space, a dot or any dash. */
const GAP = String.raw`[\p{Zs}.${DASHES}]`;
const GAP_OR_SLASH = String.raw`[\p{Zs}./${DASHES}]`;
/** Where a mail program broke a long line. In a reply the next one starts with `>`. */
const LINE_BREAK = String.raw`[\r\n]{1,4}(?:>\p{Zs}?){0,2}`;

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
function labelled(label: string, value: string): RegExp {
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

/** A short label is a word of its own. `acc` is in many a commit hash: `5f095acc7219`. */
const OWN_WORD = String.raw`(?<![\p{L}\d])`;
/** "Total accounts" and "took into account" count things; they are not labels. */
const ACCOUNT_LABEL = String.raw`(?<!into\s)account|${OWN_WORD}(?:acct|acc|a/c)`;
const ROUTING_LABEL = String.raw`routing(?:[\s_-]transit)?|${OWN_WORD}(?:aba|rtn)`;
const TAX_ID_LABEL = String.raw`ssn|itin|${OWN_WORD}tin|tax(?:payer)?[\s_-]?id(?:entification)?|social[\s_-]?security`;

/**
 * 6 to 17 digits in a row, or 6 to 24 in groups, with up to three letters on either
 * end (`X12-345678`). Five or fewer digits could be a year or an amount. After eight
 * in a row a space ends the number: in `000123456789 12 items` the 12 is not part of
 * it. Eighteen or more in a row is not a bank account.
 */
const ACCOUNT_NUMBER = String.raw`[A-Z]{0,3}(?!\d{18})(?:\d{8,17}(?!\p{Pd}?\d)|\d(?:${GAP}?\d){5,23}(?!\d))[A-Z]{0,3}`;

/** Nine digits, however they are grouped: an SSN, an ITIN or a routing number. */
const NINE_DIGITS = String.raw`\d(?:[\s./_${DASHES}]{0,3}\d){8}(?!\d)`;

/** What the name and the domain of an address are made of, for use between `[` and `]`. */
const EMAIL_NAME = String.raw`\p{L}\p{M}\p{N}_.+-`;
const EMAIL_DOMAIN = String.raw`\p{L}\p{M}\p{N}_-`;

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
 * ends the name of a guest with `#EXT#`. Three joins at most: that bounds how often one
 * run is read again, and no run can take the character that ends it (`'`, `@`, `.`), so
 * the pattern is linear.
 */
const EMAIL_RE = new RegExp(
  String.raw`(?<![${EMAIL_NAME}])[${EMAIL_NAME}]+(?:['\u2019&#!$%*~^][${EMAIL_NAME}]+){0,3}#?@[${EMAIL_DOMAIN}]+\.[.${EMAIL_DOMAIN}]*[\p{L}\p{M}\p{N}_]`,
  "gu",
);

/**
 * An address with something else in place of the `@`.
 *
 * - `ada (at) example.com`, `ada[at]example[dot]com`, so that programs don't collect it.
 *   The brackets are needed: "look at the dot product" is the same without them.
 * - `ada%40example.com`, in a web address. `engine%400.3.0` there is a version.
 */
const inBrackets = (word: string) =>
  String.raw`\p{Zs}?[(\[{<]\p{Zs}?${word}\p{Zs}?[)\]}>]\p{Zs}?`;
const EMAIL_WITHOUT_AT_RE = new RegExp(
  String.raw`(?<![%${EMAIL_NAME}])[%${EMAIL_NAME}]+(?:${inBrackets("at")}|%40(?!\d+\.\d))[${EMAIL_DOMAIN}]+(?:(?:\.|\p{Zs}dot\p{Zs}|${inBrackets("dot")})[${EMAIL_DOMAIN}]+)+`,
  "giu",
);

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

/**
 * NANP phone number, by what marks it as one. Every branch ends at `(?!\d)`, so a
 * number glued to its extension (`415-555-0132x12`) is still hidden, while the
 * middle of a longer digit run never is.
 *
 * - Parentheses: `(415) 555-0132`, `(415)5550132`, with an optional `+1`/`1` that
 *   may be glued on. The parentheses already mark the area code, so any digits do;
 *   v0.2.2 matched `(123) 456-7890` and `(415) 155-0132` too.
 * - `+1`: `+14155550132`, `+1 415-5550132`. Again any digits do.
 * - Two gaps: `415-555-0132`, `415 - 555 - 0132`, `1-415-555-0132`. Nothing else
 *   marks these, so the area and exchange codes must start `2-9` (the NANP rule),
 *   which stops dotted decimals, IPs and version strings from reading as phones.
 * - One dash: `415-5550132`. Not a dot, because `628.3185307` is a decimal, and not a
 *   space, because `450 3200000` is two columns of a table. Not when more digits follow
 *   another dash, because `302-2345678-1234567` is an order. And not after a letter,
 *   because ids look like that: `a752-6340628fabcd`.
 *
 * A bare `4155550132` is indistinguishable from an order or reference number. It
 * takes a label: see `PHONE_LABEL`.
 */
const PHONE_GAP = String.raw`(?:\p{Zs}\p{Pd}\p{Zs}|${GAP})`;
const PHONE_RE = new RegExp(
  [
    String.raw`(?:(?<!\d)\+?1${GAP}?)?\(\d{3}\)(?:\s|${GAP}){0,3}\d{3}${GAP}{0,3}\d{4}(?!\d)`,
    String.raw`(?<!\d)\+1${GAP}{0,3}\d{3}${GAP}{0,3}\d{3}${GAP}{0,3}\d{4}(?!\d)`,
    String.raw`(?<!\d)(?:\+?1${PHONE_GAP})?[2-9]\d{2}${PHONE_GAP}[2-9]\d{2}${PHONE_GAP}\d{4}(?!\d)`,
    String.raw`${OWN_WORD}[2-9]\d{2}\p{Pd}[2-9]\d{6}(?!\d|\p{Pd}\d)`,
  ].join("|"),
  "gu",
);

/**
 * A phone number of any other country, written with its `+`: `+44 20 7946 0958`,
 * `+442079460958`, `+44 (0)20 7946 0958`, `+49 30/1234567`. Without the `+`, the
 * national formats of 200 countries look like any other number.
 */
const PHONE_ABROAD_RE = new RegExp(
  String.raw`(?<!\d)\+(?:7|[2-9]\d{1,2})${GAP_OR_SLASH}?(?:\(\d{1,4}\)${GAP_OR_SLASH}?)?\d(?:${GAP_OR_SLASH}?\d){6,11}(?!\d)`,
  "gu",
);

/** "iPhone 15" is a product, and `"mobile": 1500000` counts visitors. */
const PHONE_LABEL = String.raw`(?<!i)phone|${OWN_WORD}(?:ph|tel|mob(?:ile)?(?!\W{1,4}\d{7}(?!\d))|cell|fax)`;
const PHONE_NUMBER = String.raw`(?:\(\d{1,5}\)${GAP}{0,2})?(?:\d{7,15}(?!\p{Pd}?\d)|\d(?:${GAP_OR_SLASH}?\d){6,14}(?!\d))`;

/** People also say "call 12" and "text 7", so after these a number needs its area code. */
const CALL_LABEL = String.raw`${OWN_WORD}(?:call|text|reach)(?:\s(?:me|us))?(?:\s(?:at|on))?`;
const FULL_PHONE_NUMBER = String.raw`\d{10,15}(?!\d)`;

/**
 * Payment card number, in the layouts cards are printed and typed in:
 *
 * - unseparated, 13-19 digits: `4111111111111111`;
 * - 4-digit groups: `4111 1111 1111 1111`, a short last group for 13-15 digits
 *   (`4222 2222 2222 2`), or one trailing 1-3 digit group for 17-19;
 * - Amex/Diners 4-6-5 / 4-6-4: `3782 822463 10005`.
 *
 * Between groups there can be a space, or a dot, slash, underscore or dash with or
 * without spaces around it, the same every time (`\1`, `\2`). A word may touch the card
 * (`Visa4111…`, `…1111exp12/27`), but not one that already has a digit in it: that is a
 * hash or a part number.
 *
 * The number has to start the way card numbers do: 3 to 6, or 22 to 27 for newer
 * Mastercards. That keeps rows of years out. `CARD_LOOSE_RE` still takes any start,
 * but only with single spaces or hyphens. Luhn gates every candidate, and every
 * quantifier is bounded, so the pattern is linear.
 */
const CARD_START = "(?=[3-6]|2[2-7])";
const CARD_GAP = String.raw`(?:\p{Zs}|\p{Zs}?[./_\u00b7${DASHES}]\p{Zs}?)`;
const CARD_RE = new RegExp(
  String.raw`${CARD_START}(?<!\d[A-Za-z_]*)(?:\d{13,19}|\d{4}(${CARD_GAP})\d{4}\1\d{4}\1(?:\d{4}(?:\1\d{1,3})?|\d{1,3})|\d{4}(${CARD_GAP})\d{6}\2\d{4,5})(?!\d)`,
  "gu",
);

/**
 * The v0.2.2 card recognizer, kept beside `CARD_RE`: 13-19 digits with an
 * optional space or hyphen between any two. (v0.2.2 wrote it
 * `(?:\d[ -]?){13,19}`, which could also swallow ONE trailing separator; ending
 * on a digit covers exactly the same digits without eating the space after a
 * card.) It is what redacts every
 * layout the print-layout grammar does not name — mixed separators, 8-8, 4-12,
 * 6-10, 6-13, 4-3-3-3, 4-4-4-7 — which v0.2.2 always redacted. Its looseness
 * (gluing a neighbour's digits onto a card) is harmless now: overlapping spans
 * merge into their union, so a chance Luhn-valid glue can only widen what is
 * redacted.
 */
const CARD_LOOSE_RE = /\b(?:\d[ -]?){12,18}\d\b/g;

/**
 * The same from every later digit: `Order 7 4111 1111-1111 1111`. Right after a dash only
 * if the card is in one piece or begins with a group of four. Else it is the end of an
 * order number, like the last 14 digits of `112-3456789-1234567`.
 */
const CARD_LATER_RE =
  /(?:(?<!\d-)|(?=\d{4}\b|\d{13}))\b(?:\d[ -]?){12,18}\d\b/g;

/** The groups on a card, `4111 1111 1111 1111` or `3782 822463 10005`, with any `gap`. */
const cardGroups = (gap: string) =>
  String.raw`\d{4}${gap}(?:\d{4}${gap}\d{4}${gap}\d{4}|\d{6}${gap}\d{4,5})(?!\d)`;

/** After one of these it is a card, whatever stands between the groups. */
const CARD_LABEL = String.raw`card|visa|amex|american\sexpress|maestro|discover|diners(?:\sclub)?`;
const CARD_IN_ANY_GROUPS = cardGroups(String.raw`[^\p{L}\p{N}]{1,4}`);

/**
 * A card that is spread out: tabs or wide gaps between the groups, or the end of a line in
 * one of them. Rows of a table look just like that, so a word has to stand right in front
 * of it, or nothing at all.
 */
const AFTER_A_WORD = String.raw`(?<=(?:^|(?<!\\)\p{L})[^\p{L}\p{N}\s]{0,3}\p{Zs}?[^\p{L}\p{N}\s]{0,3})`;
const CARD_SPREAD_OUT_RE = new RegExp(
  `${CARD_START}${AFTER_A_WORD}${cardGroups(String.raw`[\s>${DASHES}]{1,6}`)}`,
  "gu",
);

/** Numbers on three lines and more are a column of a table. */
function onTwoLines(card: string): boolean {
  return card.split(/[\r\n]+/).length <= 2 && luhnValid(card);
}

/** A Luhn sum counts every second digit, from the last one back, like this. */
const doubled = (digit: number) => (digit > 4 ? digit * 2 - 9 : digit * 2);

/**
 * Where the longest card at the start of a rejected `match` ends, if there is one. It
 * ends at a digit with a separator behind it, so it is never cut out of a longer run
 * of digits. It has a card's 13 digits and passes Luhn.
 *
 * One pass, like `shorterIban`. A further digit moves the doubling along by one, so
 * two sums are kept, one of them for a number that ends here and one for a number that
 * goes on, and each digit swaps them. Testing every prefix from scratch took seconds
 * on a long list of single digits.
 */
function shorterCard(match: string): number | undefined {
  let longest: number | undefined;
  let end = 0;
  let digits = 0;
  let endsHere = 0;
  let goesOn = 0;
  for (let i = 0; i < match.length; i++) {
    const digit = match.charCodeAt(i) - 48;
    if (digit >= 0 && digit <= 9) {
      [endsHere, goesOn] = [goesOn + digit, endsHere + doubled(digit)];
      digits++;
      end = i + 1;
    } else if (digits >= 13 && endsHere % 10 === 0) {
      longest = end;
    }
  }
  return longest;
}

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
    return String.raw`${country}\d{2}(?:${GAP}{0,3}[A-Z0-9]){${rest}}`;
  })
  .join("|");
const IBAN_ANY_STYLE_RE = new RegExp(
  String.raw`(?=[A-Z]{2}\d{2})(?:(?<![A-Z0-9])|(?<=IBAN))(?:${IBAN_OF_ANY_COUNTRY})(?![A-Z0-9])`,
  "giu",
);

/**
 * An amount of money: `$1,482.10`, `$1500`, `$.99`, `€85K`, `$1.5 million`, `$50-100`,
 * `USD 1,500`, and with the currency last, `1,500 USD`, `1500 dollars`, `50 €`. It is
 * read to its last digit, so no `.5 million` and no `-100` is left behind. A letter only
 * counts as "thousand" or "million" when it touches the number, so `$5 T-shirts` stays.
 *
 * Much of the world puts a space between the thousands, `EUR 30 000`, and Switzerland an
 * apostrophe. But `$45 320` is a price and the next column of a table, and so is
 * `$45.50,3` in a CSV file.
 */
const COMMAS = String.raw`,'\u2019\u066b\u066c`;
const SPACED_NUMBER = String.raw`\d{1,3}(?:\p{Zs}\d{3}){1,4}(?!\d)`;
const NUMBER = String.raw`(?:${SPACED_NUMBER}[.${COMMAS}]\d+|(?<!\$\p{Zs}?)${SPACED_NUMBER}|\.?\d+(?:[${COMMAS}]\d+|\.\d{3}(?!\d))*(?:\.\d+)?)`;
const MAGNITUDE = String.raw`(?:(?:\p{Zs}?(?:thousand|million|billion|trillion|mn|bn)|[kmbt])(?!\p{L}))?`;
const TO_NUMBER = String.raw`(?:\p{Pd}${NUMBER})?${MAGNITUDE}`;
const CURRENCY_CODE = "(?:USD|EUR|GBP)";
const AMOUNT_RE = new RegExp(
  [
    String.raw`(?:\p{Sc}|(?<!\p{L})${CURRENCY_CODE})\p{Zs}*${NUMBER}${TO_NUMBER}`,
    // In "3 €5 notes" the sign belongs to the 5.
    String.raw`(?<!\d[.${COMMAS}]?)${NUMBER}${TO_NUMBER}[\p{Zs}-]?(?:(?:${CURRENCY_CODE}|dollars?|euros?)(?!\p{L})|€(?!\d))`,
  ].join("|"),
  "giu",
);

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

/** A regex recognizer, optionally gated by a checksum/structure accept-test. */
export interface Rule {
  readonly type: EntityType;
  readonly re: RegExp;
  readonly accept?: (match: string) => boolean;
  /**
   * `"every-start"`: after each match, the next attempt begins ONE character
   * in, so a real value hidden inside a longer, rejected candidate that began
   * too early is still found. Default: resume after the (accepted) match.
   */
  readonly scan?: "every-start";
  /**
   * For a gated rule: how long the longest valid value is that a rejected match begins
   * with, if there is one (a valid value followed by more text).
   */
  readonly shorter?: (match: string) => number | undefined;
}

/**
 * The Tier-1 deterministic ruleset (generic + finance packs, v0 scope).
 * Patterns + checksums are ported from Microsoft Presidio's recognizer set;
 * we reuse the durable, well-tested structure, not Presidio's Python runtime.
 *
 * ORDER IS PRIORITY. When two rules produce spans of the same length at the
 * same offset, `mergeOverlaps` keeps the earlier one, so the label-gated
 * ROUTING / ACCOUNT rules are listed BEFORE `SSN`: `Account number: 100200300`
 * stays an ACCOUNT even though those digits are also a structurally valid SSN.
 */
export const RULES: readonly Rule[] = [
  { type: "EMAIL", re: EMAIL_RE },
  { type: "EMAIL", re: EMAIL_WITHOUT_AT_RE },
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
    accept: ibanValid,
    scan: "every-start",
  },
  {
    type: "CARD",
    re: CARD_RE,
    accept: luhnValid,
    scan: "every-start",
    shorter: shorterCard,
  },
  { type: "CARD", re: CARD_LOOSE_RE, accept: luhnValid },
  {
    type: "CARD",
    re: CARD_LATER_RE,
    accept: luhnValid,
    scan: "every-start",
    shorter: shorterCard,
  },
  { type: "CARD", re: CARD_SPREAD_OUT_RE, accept: onTwoLines },
  {
    type: "CARD",
    re: labelled(CARD_LABEL, CARD_IN_ANY_GROUPS),
    accept: luhnValid,
  },
  { type: "DATE", re: DATE_RE },
  { type: "DATE", re: DATE_IN_WORDS_RE },
  { type: "ROUTING", re: labelled(ROUTING_LABEL, NINE_DIGITS) },
  { type: "ACCOUNT", re: labelled(ACCOUNT_LABEL, ACCOUNT_NUMBER) },
  { type: "SSN", re: labelled(TAX_ID_LABEL, NINE_DIGITS) },
  { type: "SSN", re: SSN_SEPARATED_RE },
  { type: "SSN", re: SSN_BARE_RE, accept: ssnValid },
  { type: "PHONE", re: PHONE_RE },
  { type: "PHONE", re: PHONE_ABROAD_RE },
  { type: "PHONE", re: labelled(PHONE_LABEL, PHONE_NUMBER) },
  { type: "PHONE", re: labelled(CALL_LABEL, FULL_PHONE_NUMBER) },
  { type: "AMOUNT", re: AMOUNT_RE },
] as const;

/** The finance pack's merchant name set (deterministic dictionary lookup). */
export const MERCHANTS: readonly string[] = [
  "Whole Foods",
  "Starbucks",
  "Amazon",
  "Walmart",
  "Costco",
] as const;

/**
 * A tiny known-names dictionary. Real name coverage is the job of the deferred
 * NER adapter (see Roadmap); this keeps the deterministic spine self-contained
 * and the demo runnable with zero download.
 */
export const NAMES: readonly string[] = [
  "Ada Lovelace",
  "Grace Hopper",
  "Alan Turing",
] as const;
