# privacy-core

A TypeScript library that hides card numbers, email addresses and Social Security numbers before text goes to an AI, then puts them back in the answer.

[![CI](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml/badge.svg)](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml)
[![npm](https://img.shields.io/npm/v/@gainratio/privacy-core)](https://www.npmjs.com/package/@gainratio/privacy-core)
[![License](https://img.shields.io/github/license/gainratio/privacy-core)](LICENSE)

**[Website](https://privacy.gainratio.com/)** · **[Examples](https://privacy.gainratio.com/examples/)** · **[Guide](docs/API.md)** · **[How it works](docs/ARCHITECTURE.md)**

Say your app has an "ask the AI about this" button. People paste in whatever they
have: a bank statement, a bill, an email from a customer. It's full of card numbers,
account numbers and email addresses, and the AI company gets it all.

It goes in your app, just before the call to the AI. It swaps card numbers, email
addresses and [a few other things](#what-it-finds) for labels like `[CARD_1]`. You show
the person the exact text, and send it only if they click yes. When the answer comes
back, it puts the real values back in. In a web page, the swapping happens in their own
browser.

**It doesn't catch everything, so someone has to read the text before it goes.** Names
and street addresses still get sent. So do card and other numbers written in a way it
doesn't know. Version 0.3.2, the newest on npm on 1 January 2027, also sends
`Visa4111111111111111`, `$1500`, `+14155550132` and `Account Number: 000123456789`.

## Try it

You need Node 22.13 or newer. No account, no API key.

```bash
mkdir try-privacy && cd try-privacy && npm init -y && npm install @gainratio/privacy-core
```

Save this as `try.mjs`:

```js
import {
  approve,
  guardedProvider,
  redactForEgress,
  rehydrate,
  Vault,
} from "@gainratio/privacy-core";

const text =
  "Maria Lopez asked: refund $482.10 to card 4242 4242 4242 4242 and email maria@example.com.";

// 1. Swap the private values for labels. The vault remembers them, in memory.
const vault = new Vault();
const pending = await redactForEgress(text, vault);
console.log("will send: ", pending.redactedText);

// 2. In a real app, wait for a click here. The second argument is your log.
const payload = approve(pending, () => {});

// 3. Send it. This stand-in for the AI always gives the same answer.
const ai = guardedProvider({
  complete: async () => ({
    redactedText: "Hi Maria, we sent [AMOUNT_1] back to card [CARD_1].",
  }),
});
const reply = await ai.complete(payload);
console.log("AI replies:", reply.redactedText);

// 4. Put the real values back.
const answer = rehydrate(reply.redactedText, vault, payload.vaultRef);
console.log("you see:   ", answer);
```

Run `node try.mjs`. It prints:

```text
will send:  Maria Lopez asked: refund [AMOUNT_1] to card [CARD_1] and email [EMAIL_1].
AI replies: Hi Maria, we sent [AMOUNT_1] back to card [CARD_1].
you see:    Hi Maria, we sent $482.10 back to card 4242 4242 4242 4242.
```

**The name was not swapped.** The library can't recognize names.

In your own app, show the person the first line, and call `approve` only when they
click yes. The library refuses text that was never approved, unless your code calls
`unsafeBypass`. It can't tell whether anyone read it. Put
[your own call to the AI](docs/API.md#calling-a-real-model) in place of the stand-in.

If the AI changes a label to `[CARD 1]`, the person sees that and not the number. If it
makes up `[CARD_9]`, you get an error. If it mixes up two real labels, the wrong
person's number is put back and nothing warns you.

The approval screen in our [demo](docs/QUICKSTART.md):

![Each hidden value next to its label, the exact text that will be sent, and a button to approve it](docs/assets/review-step.png)

## What it finds

It hides card numbers, email addresses, US phone and Social Security numbers, and
international bank account numbers (IBANs). It also hides numbers after
`Account number:` or `Routing number:`, amounts like `$1,482.10` and dates like
`01/14/2026`. Up to version 0.3.2, they have to be written exactly that way.

Everything else is sent, apart from a few names and shops built in for the demo.
[See the full list](docs/DETECTION.md).

Those amounts and dates are always hidden, so the AI can't total a bill.

## When to use it

Use it when people paste private text into your app. To hide names and places too, use
[Presidio](https://github.com/data-privacy-stack/presidio) if you can run a Python
service, or a hosted data-loss-prevention service if another company may see the raw
text.

## What it does not do

- It misses a value written like `4111, 1111, 1111, 1111`, `123-45.6789`,
  `ada at example dot com` or `4155550132`.
- The expiry date and security code next to a card are sent.
- It does not make text anonymous. Names stay, and the words around the labels can
  point to a person.
- If other code in your app calls the AI directly, nothing is hidden.
- It keeps the real values in memory only, until the page reloads.
- A bad browser extension or a hacked package can read the real values.
- It takes at most 512 KiB of text.

## Learn more

- [Guide](docs/API.md), with signed records of what was sent
- [What it finds, and what it misses](docs/DETECTION.md)
- [How it works](docs/ARCHITECTURE.md)
- [Run the demo](docs/QUICKSTART.md)
- [Work on the code](docs/GETTING_STARTED.md) and [how to contribute](CONTRIBUTING.md)
- [What changed](CHANGELOG.md)
- [Report a security problem](SECURITY.md)

[MIT license](LICENSE). The patterns are adapted from Microsoft Presidio (MIT).
