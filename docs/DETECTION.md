# What it finds, and what it misses

This page lists the private values the library hides, and how they have to be written. If
yours isn't under "Hidden", don't count on it: the person who reads the text before it is
sent has to catch it. Back to the [README](../README.md).

It describes version 0.3.2. Whatever stands after "From the next version:" is finished but
not released yet. Version 0.3.2 and older still send it, or a piece of it. A test runs every
example in the table against both.

| Value | Hidden | Sent as it is |
| --- | --- | --- |
| Card number | `4111 1111 1111 1111`, `4111-1111-1111-1111`, `4111111111111111`, `3782 822463 10005`, `41111111 11111111`. From the next version: `Visa4111111111111111`, `4111.1111.1111.1111`, `4111/1111/1111/1111` | `4111 1111 1111 1112`, `4111&nbsp;1111&nbsp;1111&nbsp;1111` |
| Email address | `ada@example.com`, `josé.álvarez@example.com`, `kontakt@münchen-bank.example`. From the next version: `sean.o'brien@example.com` | `ada@localhost`, `ada (at) example.com`, `ada%40example.com` |
| Social Security number | `123-45-6789`, `123 45 6789`, `123.45.6789`, `123456789`, `912-70-1234`. From the next version: `SSN123-45-6789`, `SSN: 912701234`, `Tax ID: 912701234` | `123-45.6789`, `912701234` |
| Phone number | `(415) 555-0132`, `(415)555-0132`, `415-555-0132`, `415.555.0132`, `415 555 0132`, `+1 415 555 0132`. From the next version: `+14155550132`, `(415) 5550132`, `415-5550132`, `Phone: 4155550132`, `+44 20 7946 0958` | `4155550132`, `555-0132`, `123-456-7890`, `020 7946 0958` |
| International bank account number (IBAN) | `GB82 WEST 1234 5698 7654 32`, `GB82WEST12345698765432`. From the next version: `gb82west12345698765432`, `GB82-WEST-1234-5698-7654-32` | `GB82 WEST 1234 5698 7654 33` |
| Account number | `Account number: 000123456789`. From the next version: `Account Number: 000123456789`, `account number: 000123456789`, `Account number 000123456789`, `Account number: 0001 2345 6789`, `Acct: 000123456789` | `000123456789`, `Account number: 12345`, `Kontonummer: 000123456789` |
| Routing number | `Routing number: 021000021`. From the next version: `Routing Number: 021000021`, `routing number: 021000021`, `ABA 021000021` | `021000021` |
| Amount | `$1,482.10`, `$482.10`, `$1,482`, `$45`. From the next version: `$1500`, `$1482.10`, `$85K`, `$1.5 million`, `€50`, `EUR 30 000`, `1500 dollars` | `1,482.10`, `1500$`, `$-45.00`, `20 bucks` |
| Date | `01/14/2026`, `14/01/2026`. From the next version: `1/14/2026`, `01/14/26`, `01-14-2026`, `2026-01-14`, `January 14, 2026`, `14 Jan 2026` | `2026/01/14`, `03-07-85`, `January 14`, `January 1990` |
| Any of these in other digits | From the next version: `４１１１ １１１１ １１１１ １１１１`, `٤١١١ ١١١١ ١١١١ ١١١١` | `𝟒𝟏𝟏𝟏 𝟏𝟏𝟏𝟏 𝟏𝟏𝟏𝟏 𝟏𝟏𝟏𝟏` |
| Person's name | `Ada Lovelace`, `Grace Hopper`, `Alan Turing` | `Maria Lopez`, and every other name |
| Shop | `Whole Foods`, `Starbucks`, `Amazon`, `Walmart`, `Costco` | `Corner Bakery`, and every other shop |
| Anything else | nothing | `12 Main Street, Springfield`, and all other words and numbers |

A number that is broken over two lines is often sent too, and so is one that is split over
the cells of a table.

## The same number twice

Once a number is found, every other copy of it in that text has to be hidden as well,
because somebody who sees one label believes the number is gone. Version 0.3.2 hides a copy
only if it is also written in a way from the table. Else it sends the copy, or stops with an
error if the two are written the same.

From the next version: every copy is hidden, without its label and however it is spaced. In
`Account number: 000123456789`, then `I typed 0001-2345-6789`, both go.

## Partly hidden

Version 0.3.2 cuts some values in the middle, and the rest is sent:

- `sean.o'brien@example.com` became `sean.o'[EMAIL_1]`
- `Account number: 000123-456789` became `Account number: [ACCOUNT_1]-456789`
- `$1.5 million` became `[AMOUNT_1].5 million`

From the next version: these are hidden whole. This stays, in both:

- `4111 1111 1111 1111 12/27` goes out as `[CARD_1] 12/27`
- `415-555-0132x12` goes out as `[PHONE_1]x12`
- `Account number: 12345678 90` goes out as `Account number: [ACCOUNT_1] 90`
- `$50 - 100` goes out as `[AMOUNT_1] - 100`

## Hidden by mistake

Some ordinary text looks just like a private value, and then the AI can't use it:

- `Version 2.1 came out on 01/14/2026` goes out as `Version 2.1 came out on [DATE_1]`
- `Order 123456789 shipped` goes out as `Order [SSN_1] shipped`
- `Stock by store: 450 320 1200` goes out as `Stock by store: [PHONE_1]`

The next version knows more ways to write an amount and a date, so it takes more of them:

- `The bridge cost 85 million dollars` goes out as `The bridge cost [AMOUNT_1]`
- `Pay 0% for 12/24/36 months` goes out as `Pay 0% for [DATE_1] months`

## The exact rules

- **Card numbers** have 13 to 19 digits, with at most one space or hyphen between any two.
  They must pass the check that every real card number passes (the Luhn check), so a card
  number with a typo is sent. In the usual groups, or with no gaps, a card is found even
  with another number right before or after it. In unusual groups, such as
  `4111 111111111111`, version 0.3.2 can miss it there. From the next version: it is found
  there too. The usual groups can also have dots, slashes, dashes or up to three spaces
  between them, and a word can touch the number.
- **Email addresses** can use letters from any alphabet. The part after the `@` needs a
  dot. From the next version: the name can have an apostrophe or an `&` in it.
- **Social Security numbers** can have any digits when they are written with separators, so
  tax ID numbers (ITINs) are hidden too. The separator can be a hyphen, a dash, a dot or a
  space, but the same one both times. Without separators, a number is hidden only if it
  could be a real one: it doesn't start with 000, 666 or 9, and the other two parts are not
  all zeros. A nine-digit number that is something else is hidden too if it fits. From the
  next version: after a label such as `SSN`, `ITIN`, `Tax ID` or `Social Security number`,
  any nine digits are hidden, in any groups.
- **Phone numbers** have ten digits, with a space, dot or hyphen between the groups. After
  a bracket it can be left out. `+1` in front is fine. Without brackets, the area code and
  the three digits after it can't start with 0 or 1. Canada and other countries that share
  +1 work the same way. From the next version: the last seven digits can run together, and
  with `+1` all of them can. Numbers from other countries need their `+`. After a label such
  as `Phone`, `Tel`, `Mobile`, `Cell` or `Fax`, 7 to 15 digits are hidden in any groups.
- **IBANs** need capital letters, with or without spaces. The check digits must be right,
  and so must the length for that country. If the country isn't in the official list of
  IBANs, any length from 15 works. SWIFT codes and UK sort codes are sent. From the next
  version: small letters, dots and dashes work too, for the countries in that list.
- **Account and routing numbers** are found only after `Account number:` or
  `Routing number:`, spelled exactly like that. An account number has 6 to 17 digits and a
  routing number has 9, with no gaps. A shorter account number could be a year or an
  amount, so it is sent. From the next version: the label can be `Account`, `Acct`, `A/C`,
  `Routing` or `ABA`, in capitals or not, with or without "number", "no." or a colon. The
  number can be in groups, and up to three letters can touch it. Labels have to be in
  English, and come first.
- **Amounts** start with a dollar sign and have commas between the thousands. The cents can
  be left out. From the next version: so can the commas. Any currency sign works, and so do
  `USD`, `EUR` and `GBP`, before the number or after it, and `dollars`, `euros` and `€`
  after it. `K`, `million` and the end of a range like `$50-100` are hidden with it.
- **Dates** are two digits, two digits and four digits, with slashes. From the next version:
  the day and month can have one digit, and the year two. Dashes, dots and English month
  names work, and so does the year first, with dashes. Time stamps such as
  `2026-01-14T10:00:00Z` are sent, and so is a date in a web address.
- **Names and shops** are the three names and five shops in the table. They are there for
  the demo. Finding other names isn't built yet.

## How this is tested

- [`test/readme.contract.test.ts`](../test/readme.contract.test.ts) runs every example in
  the table and in the lists above, against the published 0.3.2 and against this code.
- [`test/everyday-formats.test.ts`](../test/everyday-formats.test.ts) has 193 made-up examples
  with a private value in them, and 104 ordinary ones. It counts how many 0.3.2 and this
  code get right.
- [`test/detector-completeness.test.ts`](../test/detector-completeness.test.ts) sends
  twelve common formats the way an app does, and fails if the value, or a piece that
  identifies it, reaches the network. It also checks a few things that must not be hidden,
  such as reference numbers that look like phone numbers.
- The [browser test](QUICKSTART.md#prove-it-without-watching) does the same in Chromium
  for every private value in the demo's bank statement. That covers amounts, dates, and
  account and routing numbers too.
- [`test/v032-recall-floor.test.ts`](../test/v032-recall-floor.test.ts) and
  [`test/v022-recall-floor.test.ts`](../test/v022-recall-floor.test.ts) fail if something
  that version 0.3.2 or 0.2.2 hid is no longer hidden.
