import { describe, expect, it } from "vitest";
import {
  approve,
  ResidualValueError,
  redactForEgress,
  rehydrate,
  Vault,
} from "../src/index.js";

/**
 * A private value written twice. Somebody who sees `[CARD_1]` where the first copy
 * was believes the card is hidden, so a second copy must never be sent: not without
 * its label, and not in another style.
 *
 * Both copies are hidden. Underneath sits a second guard, which looks at the finished
 * text and refuses to go on if a hidden value is still in it. Refusing is the
 * fallback; hiding is the win.
 */

const redact = async (text: string) => {
  const vault = new Vault();
  const pending = await redactForEgress(text, vault);
  return { vault, payload: approve(pending, () => {}) };
};

const TWICE: readonly (readonly [string, string, string])[] = [
  [
    "a card, in two styles",
    "Card 4242 4242 4242 4242, again 4242_4242_4242_4242.",
    "Card [CARD_1], again [CARD_2].",
  ],
  [
    "a card, the second time in a list of numbers",
    "Card 4242 4242 4242 4242 (4242, 4242, 4242, 4242)",
    "Card [CARD_1] ([CARD_2])",
  ],
  [
    "a card, the second time over two lines",
    "Card 4242424242424242\n4242 4242\n4242 4242",
    "Card [CARD_1]\n[CARD_2]",
  ],
  [
    "an account number, the second time without its label",
    "Account number: 1234567890. Please confirm 1234567890 is correct.",
    "Account number: [ACCOUNT_1]. Please confirm [ACCOUNT_1] is correct.",
  ],
  [
    "an account number that could be a Social Security number",
    "Account number: 123456789. Please confirm 123456789.",
    "Account number: [ACCOUNT_1]. Please confirm [SSN_1].",
  ],
  [
    "an account number, without its label and in another style",
    "Account number: 000123456789. I typed 0001-2345-6789.",
    "Account number: [ACCOUNT_1]. I typed [ACCOUNT_2].",
  ],
  [
    "an account number, without its label and with wide gaps",
    "Account number: 000123456789. I typed 0001 - 2345 - 6789.",
    "Account number: [ACCOUNT_1]. I typed [ACCOUNT_2].",
  ],
  [
    "an account number, before its label",
    "000123456789 is mine.\nAccount number: 000123456789",
    "[ACCOUNT_1] is mine.\nAccount number: [ACCOUNT_1]",
  ],
  [
    "an account number with letters, in another case",
    "Account number: X12-345678, or x12345678",
    "Account number: [ACCOUNT_1], or [ACCOUNT_2]",
  ],
  [
    "an account number, the first time with a word stuck to it",
    "Account number:000123456789Statement period January. Paid from 000123456789 today",
    "Account number:[ACCOUNT_1]Statement period January. Paid from [ACCOUNT_1] today",
  ],
  [
    "an account number, the second time with a word stuck to it",
    "Account number: 000123456789, ref000123456789, 0001-2345-6789paid",
    "Account number: [ACCOUNT_1], ref[ACCOUNT_1], [ACCOUNT_2]paid",
  ],
  [
    "an account number with letters, the second time without them",
    "Account number: GB12345678. Paid from 12345678",
    "Account number: [ACCOUNT_1]. Paid from [ACCOUNT_2]",
  ],
  [
    "an account number, read out digit by digit",
    "Account number: 0 0 0 1 2 3 4 5 6 7 8 9. So 0 0 0 1 2 3 4 5 6 7 8 9?",
    "Account number: [ACCOUNT_1]. So [ACCOUNT_1]?",
  ],
  [
    "an account number, without its label and in Arabic digits",
    "Account number: 1234567. I typed \u0661\u0662\u0663\u0664\u0665\u0666\u0667.",
    "Account number: [ACCOUNT_1]. I typed [ACCOUNT_2].",
  ],
  [
    "an account number, the second time after a written-out line break",
    "Account number: 1234567.\\n1234567 was charged.",
    "Account number: [ACCOUNT_1].\\n[ACCOUNT_1] was charged.",
  ],
  [
    "a routing number, without its label",
    "Routing number: 021000021. Funds were sent to 021000021 today.",
    "Routing number: [ROUTING_1]. Funds were sent to [ROUTING_1] today.",
  ],
  [
    "an account number, right behind the first",
    "Account number: 021000021 021000021",
    "Account number: [ACCOUNT_1] [ACCOUNT_1]",
  ],
  [
    "a social security number, in two styles",
    "SSN 123-45-6789, or 123/45/6789",
    "SSN [SSN_1], or [SSN_2]",
  ],
  [
    "a phone number, with and without its country code",
    "Call +1 415-555-0132. I mean 4155550132, or 14155550132.",
    "Call [PHONE_1]. I mean [PHONE_2], or [PHONE_3].",
  ],
  [
    "an IBAN, in two styles",
    "IBAN GB82 WEST 1234 5698 7654 32, or gb82/west/1234/5698/7654/32",
    "IBAN [IBAN_1], or [IBAN_2]",
  ],
  [
    "an IBAN, the second time with words stuck to both ends",
    "IBAN GB82 WEST 1234 5698 7654 32, or refGB82WEST12345698765432paid",
    "IBAN [IBAN_1], or refGB[IBAN_2]paid",
  ],
  [
    "an IBAN that ends with a letter, the second time with a word stuck to it",
    "IBAN MT84 MALT 0110 0001 2345 MTLC AST0 01S, or xMT84MALT011000012345MTLCAST001Sx",
    "IBAN [IBAN_1], or xMT[IBAN_2]Sx",
  ],
  [
    "the longest IBAN there can be, the second time in small letters",
    "IBAN XX96 0110 1012 3456 7890 1234 5678 9012 34, or xx96011010123456789012345678901234",
    "IBAN [IBAN_1], or [IBAN_2]",
  ],
  [
    "a date, the second time in a web address",
    "From 2026-01-14: https://example.com/blog/2026-01-14-update",
    "From [DATE_1]: https://example.com/blog/[DATE_1]-update",
  ],
  [
    "a date, the second time in a time stamp",
    "From 2026-01-14: 2026-01-14T10:00:00Z INFO started",
    "From [DATE_1]: [DATE_1]T10:00:00Z INFO started",
  ],
  // Nothing tells "100000000 yen" from the routing number it equals, so it goes too.
  [
    "a routing number that is also an amount",
    "Routing number: 100000000. Budget is 100000000 yen approved.",
    "Routing number: [ROUTING_1]. Budget is [ROUTING_1] yen approved.",
  ],
];

describe("a private value written twice is hidden twice", () => {
  it.each(TWICE)("%s", async (_, text, sendable) => {
    const { vault, payload } = await redact(text);
    expect(payload.redactedText).toBe(sendable);
    // Each copy comes back just as it was typed.
    const restored = rehydrate(payload.redactedText, vault, payload.vaultRef);
    expect(restored).toBe(text);
  });
});

/**
 * The same digits inside a longer word are another number: an order id or a tracking
 * number. Hiding half of one would spoil it, and refusing the whole text over it was
 * a false alarm.
 */
describe("a longer number that contains a private one is left alone", () => {
  it.each([
    [
      "Account number: 123456789. Order 0123456789A confirmed.",
      "Account number: [ACCOUNT_1]. Order 0123456789A confirmed.",
    ],
    [
      "Account number: 100200300. Tracking: 1002003009 shipped.",
      "Account number: [ACCOUNT_1]. Tracking: 1002003009 shipped.",
    ],
    [
      "I paid $1500 for 1500 of them on 1/5/26, and sold 1526.",
      "I paid [AMOUNT_1] for 1500 of them on [DATE_1], and sold 1526.",
    ],
    [
      "On Jan 14,     2026, and not in 2026 or on Jan 14,     20267.",
      "On [DATE_1], and not in 2026 or on Jan 14,     20267.",
    ],
    [
      "On Jan 14,     2026, and not in Jan, Jan or xJan 14,     2026.",
      "On [DATE_1], and not in Jan, Jan or xJan 14,     2026.",
    ],
    // With a 1 in front it would be the same phone number, but here the 1 counts.
    ["1. 415-555-0132 and 2. 415-555-0199", "1. [PHONE_1] and 2. [PHONE_2]"],
    ["1) (415) 555-0132", "1) [PHONE_1]"],
  ])("%s", async (text, sendable) => {
    expect((await redact(text)).payload.redactedText).toBe(sendable);
  });

  // "Amazon" is a shop, and "Amazon@example.com" starts at the same place. The guard
  // must not take the shop inside the hidden address for a leftover.
  it("does not refuse a shop's name inside a hidden email address", async () => {
    const text = "Contact Amazon@example.com about the order.";
    expect((await redact(text)).payload.redactedText).toBe(
      "Contact [EMAIL_1] about the order.",
    );
  });
});

/**
 * A copy that both the rules and the repeat search pass over: no date starts in the
 * middle of a word, and no number has five spaces in it.
 */
const PASSED_OVER = "On Jan 14,     2026 \u00e9Jan 14,     2026";

const IN_OTHER_DIGITS = PASSED_OVER.replace(
  /2026$/,
  "\uff12\uff10\uff12\uff16",
);

/** Each word of the value also stands somewhere else, and there it is no copy. */
const BEHIND_ITS_WORDS = PASSED_OVER.replace(
  " \u00e9",
  ", not in Jan, not 14 and not 2026: \u00e9",
);

describe("the guard underneath refuses what would still be sent", () => {
  it.each([PASSED_OVER, IN_OTHER_DIGITS, BEHIND_ITS_WORDS])(
    "refuses a text that still has a hidden value in it: %s",
    async (text) => {
      await expect(redactForEgress(text, new Vault())).rejects.toThrow(
        ResidualValueError,
      );
    },
  );

  // The search used to be a regular expression made from the value. This one was too
  // large for that, and the error message had the whole value in it.
  it("can look for a very long value", async () => {
    const text = `${"0000 ".repeat(10_000)}code 0000`;
    expect((await redact(text)).payload.redactedText).toBe(
      "[CARD_1] code 0000",
    );
  });

  it("lets a text through with nothing left in it", async () => {
    const text = "Card 4242 4242 4242 4242 for Ada Lovelace at Whole Foods.";
    expect((await redact(text)).payload.redactedText).toBe(
      "Card [CARD_1] for [NAME_1] at [MERCHANT_1].",
    );
  });

  it("leaves nothing that could be approved and sent", async () => {
    // Collect what was minted instead of starting from "": an empty string would
    // pass a "does not contain the value" check no matter what happened.
    const minted: string[] = [];
    await expect(async () => {
      minted.push((await redact(PASSED_OVER)).payload.redactedText);
    }).rejects.toThrow(ResidualValueError);
    expect(minted).toEqual([]);
  });
});
