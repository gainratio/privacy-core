# What it finds, and what it misses

This page lists the private values the library hides, and how they have to be written. If
yours isn't under "Hidden", don't count on it: the person who reads the text before it is
sent has to catch it. Back to the [README](../README.md).

It describes version 0.3.2. Whatever stands after "From the next version:" is finished but
not released yet. Version 0.3.2 and older still send it, or a piece of it. A test runs every
example in the table against both.

| Value | Hidden | Sent as it is |
| --- | --- | --- |
| Card number | `4111 1111 1111 1111`, `4111-1111-1111-1111`, `4111111111111111`, `3782 822463 10005`, `41111111 11111111`. From the next version: `Visa4111111111111111`, `4111.1111.1111.1111`, `4111/1111/1111/1111`, `4111_1111_1111_1111`, `Card: 4111, 1111, 1111, 1111` | `4111 1111 1111 1112`, `4111, 1111, 1111, 1111`, `4111.1111 1111.1111`, `4111&nbsp;1111&nbsp;1111&nbsp;1111` |
| Email address | `ada@example.com`, `josé.álvarez@example.com`, `kontakt@münchen-bank.example`. From the next version: `sean.o'brien@example.com`, `ada (at) example.com`, `ada[at]example[dot]com`, `ada%40example.com` | `ada at example dot com`, `ada @ example.com`, `"ada l"@example.com`, `ada@localhost` |
| Social Security number | `123-45-6789`, `123 45 6789`, `123.45.6789`, `123456789`, `912-70-1234`. From the next version: `SSN123-45-6789`, `123 - 45 - 6789`, `123/45/6789`, `SSN: 123 456 789`, `Tax ID: 912701234` | `123-45.6789`, `123-456789`, `912701234`, `SSN ending in 6789` |
| Phone number | `(415) 555-0132`, `(415)555-0132`, `415-555-0132`, `415.555.0132`, `415 555 0132`, `+1 415 555 0132`. From the next version: `+14155550132`, `(415) 5550132`, `415-5550132`, `Phone: 4155550132`, `+44 20 7946 0958` | `4155550132`, `415 5550132`, `415/555-0132`, `555-0132`, `123-456-7890`, `020 7946 0958` |
| International bank account number (IBAN) | `GB82 WEST 1234 5698 7654 32`, `GB82WEST12345698765432`. From the next version: `gb82west12345698765432`, `GB82-WEST-1234-5698-7654-32` | `GB82 WEST 1234 5698 7654 33` |
| Account number | `Account number: 000123456789`. From the next version: `Account Number: 000123456789`, `account number: 000123456789`, `Account number 000123456789`, `Account number: 0001 2345 6789`, `Acct: 000123456789` | `000123456789`, `Account number: 12345`, `Account ending in 6789`, `Account 1234 5678 9012`, `Kontonummer: 000123456789` |
| Routing number | `Routing number: 021000021`. From the next version: `Routing Number: 021000021`, `routing number: 021000021`, `ABA 021000021` | `021000021` |
| Amount | `$1,482.10`, `$482.10`, `$1,482`, `$45`. From the next version: `$1500`, `$1482.10`, `$85K`, `$1.5 million`, `€50`, `EUR 30 000`, `1500 dollars` | `1,482.10`, `1500$`, `$-45.00`, `$ (1,482.10)`, `20 bucks` |
| Date | `01/14/2026`, `14/01/2026`. From the next version: `1/14/2026`, `01/14/26`, `01-14-2026`, `2026-01-14`, `January 14, 2026`, `14 Jan 2026` | `2026/01/14`, `20260114`, `Jan-14-2026`, `03-07-85`, `07.03.85`, `January 14`, `January 1990` |
| Any of these in other digits | From the next version: `４１１１ １１１１ １１１１ １１１１`, `٤١١١ ١١١١ ١١١١ ١١١١` | `𝟒𝟏𝟏𝟏 𝟏𝟏𝟏𝟏 𝟏𝟏𝟏𝟏 𝟏𝟏𝟏𝟏` |
| Person's name | `Ada Lovelace`, `Grace Hopper`, `Alan Turing` | `Maria Lopez`, and every other name |
| Shop | `Whole Foods`, `Starbucks`, `Amazon`, `Walmart`, `Costco` | `Corner Bakery`, and every other shop |
| Anything else | nothing | `12 Main Street, Springfield`, `CVV 123, expires 12/27`, `EIN 12-3456789`, `Passport X1234567`, `Sort code 20-00-00`, and all other words and numbers |

A number that is split over the cells of a table is sent too, and one that runs over the end
of a line often is. From the next version: a card that runs over the end of a line is found if
a word stands right in front of it, and a Social Security number if the line ends after a
dash. Numbers split over table cells are still sent.

## The same number twice

Somebody who sees one label believes the number is gone, so the other copies of it in the
text matter just as much. Version 0.3.2 hides a copy only if it is also written in a way from
the table. Else it sends the copy, or stops with an error if the two are written the same.

From the next version: copies are hidden too. They need no label, they can be in other
groups, and they can touch a word. One number typed in two ways gets two labels:
`Account number: 000123456789, ref0001-2345-6789` goes out as
`Account number: [ACCOUNT_1], ref[ACCOUNT_2]`. Once a date is hidden, its copies in time stamps
and web addresses are hidden too. `2026-01-14, 2026-01-14T10:00:00Z` goes out as
`[DATE_1], [DATE_1]T10:00:00Z`.

Some copies are still sent:

- Gaps wider than three spaces, or with letters in them. `SSN 123456789, or 123    45    6789`
  goes out as `SSN [SSN_1], or 123    45    6789`, and `SSN 123456789, 123&nbsp;45&nbsp;6789`
  goes out as `SSN [SSN_1], 123&nbsp;45&nbsp;6789`
- Phone numbers from other countries without the country code. `+44 20 7946 0958, 020 7946 0958`
  goes out as `[PHONE_1], 020 7946 0958`
- US phone numbers without the area code. `(415) 555-0132, or 555-0132` goes out as
  `[PHONE_1], or 555-0132`
- Amounts without their sign. `$1500, yes, 1500` goes out as `[AMOUNT_1], yes, 1500`
- Dates and email addresses in a style from the right-hand column of the table.
  `2026-01-14, or 20260114` goes out as `[DATE_1], or 20260114`

## Partly hidden

Version 0.3.2 cuts some values in the middle, and the rest is sent:

- `sean.o'brien@example.com` became `sean.o'[EMAIL_1]`
- `Account number: 000123-456789` became `Account number: [ACCOUNT_1]-456789`
- `$1.5 million` became `[AMOUNT_1].5 million`

From the next version: these are hidden whole. This stays, in both:

- `4111 1111 1111 1111 12/27` goes out as `[CARD_1] 12/27`
- `415-555-0132x12` goes out as `[PHONE_1]x12`
- `ada/l@example.com` goes out as `ada/[EMAIL_1]`
- `Account number: 12345678 90` goes out as `Account number: [ACCOUNT_1] 90`
- `Account number: 000123456789, 000987654321` goes out as
  `Account number: [ACCOUNT_1], 000987654321`
- `$50 - 100` goes out as `[AMOUNT_1] - 100`

## Hidden by mistake

Some ordinary text looks just like a private value, and then the AI can't use it:

- `Version 2.1 came out on 01/14/2026` goes out as `Version 2.1 came out on [DATE_1]`
- `Order 123456789 shipped` goes out as `Order [SSN_1] shipped`
- `Stock by store: 450 320 1200` goes out as `Stock by store: [PHONE_1]`
- `Sales: 4500 3200 1200 5400` goes out as `Sales: [CARD_1]`. One in ten such rows passes the
  check for card numbers.
- `Order 112-3456789-1234562` goes out as `Order [CARD_1]`. One in ten order numbers in this
  style passes that check, too.
- `echo $1` goes out as `echo [AMOUNT_1]`

The next version knows more ways to write a value, so it also takes more of these:

- `The bridge cost 85 million dollars` goes out as `The bridge cost [AMOUNT_1]`
- `Pay 0% for 12/24/36 months` goes out as `Pay 0% for [DATE_1] months`
- `+20 4500 3200` goes out as `[PHONE_1]`, also when it is a change and two more columns of a
  table
- `Mug,$19,5` goes out as `Mug,[AMOUNT_1]`, and in a CSV file the 5 was the next cell

Amounts and that phone number aside, it takes no more out of a table than 0.3.2, unless a
long row passes the check for card numbers. A test compares the two on thousands of random
tables and order numbers.

## The exact rules

- **Card numbers** have 13 to 19 digits, with at most one space or hyphen between any two.
  They must pass the check that every real card number passes (the Luhn check), so a card
  number with a typo is sent. In the usual groups, or with no gaps, a card is found even
  with another number right before or after it. In unusual groups, such as
  `4111 111111111111`, version 0.3.2 can miss it there. From the next version: it is found
  there too. After a dash its first group needs four digits, because else it could be the end
  of an order number. The usual groups can also have dots, slashes, underscores or dashes
  between them, the same one every time, and a word can touch the number. After a label with a
  colon, such as `Card:` or `Visa:`, anything but a letter or a digit can stand between the
  groups. Without one, commas don't work, because lists of numbers have them. Wide gaps, tabs
  and one line end work right after any other word, but not at the start of a line: that
  could be a row of a table.
- **Email addresses** can use letters from any alphabet. The part after the `@` needs a
  dot. From the next version: the name can have an apostrophe in it, or a mark such as `&`
  or `#`. Not `/` or `=`, because file names and settings look like that. An "at" needs its
  brackets, like `(at)` or `[at]`. Behind one, "dot" works without them too. `%40` is how an
  `@` is written in a web address.
- **Social Security numbers** can have any digits when they are written with separators, so
  tax ID numbers (ITINs) are hidden too. The separator can be a hyphen, a dash, a dot or a
  space, but the same one both times. Two spaces, or a line end instead of one of the spaces,
  could be the gap in a table, so such a number is sent. Without separators, a number is
  hidden only if it could be a real one: it doesn't start with 000, 666 or 9, and the other
  two parts are not all zeros. A nine-digit number that is something else is hidden too if it
  fits. From the next version: a slash or an underscore works too, the marks can have spaces
  around them, and in `123-45-6789` a line can end after a dash. After a label such as `SSN`,
  `ITIN`, `Tax ID` or `Social Security number`, any nine digits are hidden, in any groups.
- **Phone numbers** have ten digits, with a space, dot or hyphen between the groups. After
  a bracket it can be left out. `+1` in front is fine. Without brackets, the area code and
  the three digits after it can't start with 0 or 1. Canada and other countries that share
  +1 work the same way. From the next version: the last seven digits can run together after
  a bracket or a dash, and with `+1` all of them can. Numbers from other countries need
  their `+`. After a label such as `Phone:`, `Tel:`, `Mobile:`, `Cell:` or `Fax:`, 7 to 30
  digits are hidden in any groups, so two numbers with a slash between them both go. Only
  `Mobile: 5550132` is not, because reports count visitors that way.
- **IBANs** need capital letters, with or without spaces. The check digits must be right,
  and so must the length for that country. If the country isn't in the official list of
  IBANs, any length from 15 works. SWIFT codes and UK sort codes are sent. From the next
  version: small letters and any groups work too, for the countries in that list, as long as
  at least half of the IBAN is digits. English sentences can look like one. The next word can
  touch its end, and the word `IBAN` its beginning.
- **Account and routing numbers** are found only after `Account number:` or
  `Routing number:`, spelled exactly like that. An account number has 6 to 17 digits and a
  routing number has 9, with no gaps. A shorter account number could be a year or an
  amount, so it is sent. From the next version: the label can be `Account`, `Acct`, `A/C`,
  `Routing` or `ABA`, in capitals or not, with or without "number", "no." or a colon. The
  number can be in groups. An account number can begin with up to three letters, and any word
  can touch its end. Labels have to be in English and come right before the number, not at
  the top of a column. Each one covers a single number.
- **Gaps.** From the next version: after a label or a `+`, and in an IBAN, up to three
  spaces, dots, dashes, slashes or underscores can stand between two groups, as in
  `Account number: 0001 - 2345 - 6789`. A full stop with a space behind it ends the number,
  and so do spaces in front of an amount like `4,500.00`. Some web pages put invisible
  characters into long numbers. They count as spaces, and an email address can have them too.
- **Labels** of every kind can also be words in a table, like `Savings account 4500 3200` or
  `Phone 120 135 128`. So a number of up to seven digits, or one with spaces in it, is
  hidden only after a colon, `#`, `=`, "number", "no.", "is", `SSN`, `ITIN`, `Acct` or
  `Tel`. A longer number doesn't need that, and neither does one with dashes in it or a zero
  in front. A decimal with up to five digits before the point, such as `1250.25`, is never
  taken for an account or a phone number.
- **Amounts** start with a dollar sign and have commas between the thousands. The cents can
  be left out. From the next version: so can the commas. Any currency sign works, and so do
  `USD`, `EUR` and `GBP`, before the number or after it, and `dollars`, `euros` and `€`
  after it. `K`, `million` and the end of a range like `$50-100` are hidden with it.
- **Dates** are two digits, two digits and four digits, with slashes. From the next version:
  the day and month can have one digit. Dashes, dots and English month names work, and so
  does the year first, with dashes. The year can have two digits in `01/14/26` and
  `14-Jan-26`, but not in `14 Jan 26` or `01-14-26`. Time stamps such as
  `2026-01-14T10:00:00Z` are sent, and so is a date in a web address, unless the same date
  stands on its own somewhere in the text.
- **Names and shops** are the three names and five shops in the table. They are there for
  the demo. Finding other names isn't built yet.

## How this is tested

- [`test/readme.contract.test.ts`](../test/readme.contract.test.ts) runs every example in
  the table and in the lists above, against the published 0.3.2 and against this code.
- [`test/everyday-formats.test.ts`](../test/everyday-formats.test.ts) has 314 made-up examples
  with a private value in them. Version 0.3.2 hides 35 of them and this code hides 263. It
  also has 137 ordinary lines. Version 0.3.2 takes something out of 10 and this code out of
  16.
- [`test/ordinary-tables.test.ts`](../test/ordinary-tables.test.ts) makes 12,000 random
  tables and 4,000 order numbers, and fails if something is taken out of one that version
  0.3.2 left in it.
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
