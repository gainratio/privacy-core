# What it finds, and what it misses

This page lists the private values the library hides, and how they have to be written. If
yours isn't under "Hidden", don't count on it: the person who reads the text before it is
sent has to catch it. Back to the [README](../README.md).

It describes version 0.3.2. A test runs every example in the table.

| Value | Hidden | Sent as it is |
| --- | --- | --- |
| Card number | `4111 1111 1111 1111`, `4111-1111-1111-1111`, `4111111111111111`, `3782 822463 10005`, `41111111 11111111` | `Visa4111111111111111`, `4111.1111.1111.1111`, `4111/1111/1111/1111` |
| Email address | `ada@example.com`, `josé.álvarez@example.com`, `kontakt@münchen-bank.example` | `ada@localhost`, `ada (at) example.com` |
| Social Security number | `123-45-6789`, `123 45 6789`, `123.45.6789`, `123456789`, `912-70-1234` | `SSN123-45-6789`, `123-45.6789`, `912701234` |
| US phone number | `(415) 555-0132`, `(415)555-0132`, `415-555-0132`, `415.555.0132`, `415 555 0132`, `+1 415 555 0132` | `+14155550132`, `4155550132`, `(415) 5550132`, `415-5550132`, `555-0132`, `123-456-7890`, `+44 20 7946 0958` |
| International bank account number (IBAN) | `GB82 WEST 1234 5698 7654 32`, `GB82WEST12345698765432` | `gb82west12345698765432`, `GB82-WEST-1234-5698-7654-32` |
| Account number | `Account number: 000123456789` | `Account Number: 000123456789`, `account number: 000123456789`, `Account number 000123456789`, `Account number: 0001 2345 6789`, `Account number: 12345`, `Acct: 000123456789`, `000123456789` |
| Routing number | `Routing number: 021000021` | `Routing Number: 021000021`, `routing number: 021000021`, `021000021` |
| Amount | `$1,482.10`, `$482.10`, `$1,482`, `$45` | `$1500`, `$1482.10`, `$85K`, `€50`, `1,482.10` |
| Date | `01/14/2026`, `14/01/2026` | `1/14/2026`, `01/14/26`, `2026-01-14`, `January 14, 2026` |
| Person's name | `Ada Lovelace`, `Grace Hopper`, `Alan Turing` | `Maria Lopez`, and every other name |
| Shop | `Whole Foods`, `Starbucks`, `Amazon`, `Walmart`, `Costco` | `Corner Bakery`, and every other shop |
| Anything else | nothing | `12 Main Street, Springfield`, and all other words and numbers |

## Partly hidden

The library can cut a value in the middle. A piece of it is then still sent:

- `sean.o'brien@example.com` goes out as `sean.o'[EMAIL_1]`
- `Account number: 000123-456789` goes out as `Account number: [ACCOUNT_1]-456789`
- `$1.5 million` goes out as `[AMOUNT_1].5 million`

The same number written in two ways is hidden only where it is written in a way from the
table:

- `Card 4242 4242 4242 4242, again 4242.4242.4242.4242` goes out as
  `Card [CARD_1], again 4242.4242.4242.4242`

Expiry dates and extensions stay:

- `4111 1111 1111 1111 12/27` goes out as `[CARD_1] 12/27`
- `415-555-0132x12` goes out as `[PHONE_1]x12`

## The exact rules

- **Card numbers** have 13 to 19 digits, with at most one space or hyphen between any two.
  They must pass the check that every real card number passes (the Luhn check), so a card
  number with a typo is sent. In the usual groups, or with no gaps, a card is found even
  with another number right before or after it. In unusual groups, such as
  `4111 111111111111`, version 0.3.2 can miss it there. The code on GitHub already finds
  it, but that isn't released yet.
- **Email addresses** can use letters from any alphabet. The part after the `@` needs a
  dot.
- **Social Security numbers** can have any digits when they are written with separators, so
  tax ID numbers (ITINs) are hidden too. The separator can be a hyphen, a dash, a dot or a
  space, but the same one both times. Without separators, a number is hidden only if it
  could be a real one: it doesn't start with 000, 666 or 9, and the other two parts are not
  all zeros. A nine-digit number that is something else is hidden too if it fits.
- **Phone numbers** have ten digits, with a space, dot or hyphen between the groups. After
  a bracket it can be left out. `+1` in front is fine. Without brackets, the area code and
  the three digits after it can't start with 0 or 1. Canada and other countries that share
  +1 work the same way.
- **IBANs** need capital letters, with or without spaces. The check digits must be right,
  and so must the length for that country. If the country isn't in the official list of
  IBANs, any length from 15 works. SWIFT codes and UK sort codes are sent.
- **Account and routing numbers** are found only after `Account number:` or
  `Routing number:`, spelled exactly like that. An account number has 6 to 17 digits and a
  routing number has 9, with no gaps. A shorter account number could be a year or an
  amount, so it is sent.
- **Amounts** start with a dollar sign and have commas between the thousands. The cents can
  be left out.
- **Dates** are two digits, two digits and four digits, with slashes.
- **Names and shops** are the three names and five shops in the table. They are there for
  the demo. Finding other names isn't built yet.

## How this is tested

- [`test/readme.contract.test.ts`](../test/readme.contract.test.ts) runs every example in
  the table and under "Partly hidden".
- [`test/detector-completeness.test.ts`](../test/detector-completeness.test.ts) sends
  twelve common formats the way an app does, and fails if the value, or a piece that
  identifies it, reaches the network. It also checks a few things that must not be hidden,
  such as reference numbers that look like phone numbers.
- The [browser test](QUICKSTART.md#prove-it-without-watching) does the same in Chromium
  for every private value in the demo's bank statement. That covers amounts, dates, and
  account and routing numbers too.
- [`test/v022-recall-floor.test.ts`](../test/v022-recall-floor.test.ts) keeps a copy of
  the rules from version 0.2.2, and fails if something they hid is no longer hidden.
