# @gainratio/privacy-core

Hides card numbers, emails and Social Security numbers before text goes to an AI, then puts them back in the answer.

[![CI](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml/badge.svg)](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml)
[![npm](https://img.shields.io/npm/v/@gainratio/privacy-core)](https://www.npmjs.com/package/@gainratio/privacy-core)
[![License](https://img.shields.io/github/license/gainratio/privacy-core)](LICENSE)

**[Website](https://privacy.gainratio.com/)** · **[Examples](https://privacy.gainratio.com/examples/)** · **[Guide](docs/API.md)** · **[How it works](docs/ARCHITECTURE.md)**

Say your app has an "ask the AI about this" button. People paste in whatever they
have: a bank statement, a bill, an email from a customer. It is full of card
numbers, account numbers and email addresses. If you send it as it is, the AI
company gets all of it.

This TypeScript library goes in your app, just before the call to the AI. It swaps
card numbers, email addresses and [a few other things](#what-it-finds) for labels
like `[CARD_1]`. **Names and street addresses still get sent.** You show the person
the exact text, and send it only if they click yes. When the answer comes back, the
library puts the real values back in. In a web page, the swap happens in the person's
browser, before the text goes to the AI.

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

Run `node try.mjs`. You should see:

```text
will send:  Maria Lopez asked: refund [AMOUNT_1] to card [CARD_1] and email [EMAIL_1].
AI replies: Hi Maria, we sent [AMOUNT_1] back to card [CARD_1].
you see:    Hi Maria, we sent $482.10 back to card 4242 4242 4242 4242.
```

**The name was not swapped.** The library can't recognize names, so someone has to
read the text before it goes.

In your own app, show the first line to the person, and call `approve` only when they
click yes. The library refuses text that was never approved, but it can't tell whether
anyone really read it. Put [your own call to the AI](docs/API.md#calling-a-real-model)
in place of the stand-in.

If the AI changes a label to `[CARD 1]`, the person sees that and not the number. If it
makes up a `[CARD_9]`, you get an error.

Here's the approval screen in our [demo](docs/QUICKSTART.md):

![Each private value next to its label, the exact text that will be sent, and a button to approve it](docs/assets/review-step.png)

## What it finds

It hides card numbers, email addresses, US phone and Social Security numbers,
international bank account numbers (IBANs), numbers written after "Account number:" or
"Routing number:", dollar amounts, and dates like 01/14/2026. An unusual way of writing
one can slip through: see [the exact list](docs/DETECTION.md).

Everything else goes out as it is. (A few names and shops are built in for the demo.)

The amounts and dates are always hidden, so the AI can't total a bill. It can still
explain a charge or help write a reply.

## When to use it

Use it when people paste private text into your app. Use something else if you need:

- **Names, places and many more types:**
  [Microsoft Presidio](https://github.com/microsoft/presidio), if you can run a
  Python service.
- **This kind of check inside a Python server:**
  [LLM Guard](https://github.com/protectai/llm-guard).
- **The widest detection, if another company may see the raw text:** a hosted
  data-loss-prevention service.

## What it does not do

- It does not make text anonymous. Names stay, and the words around the labels can
  still point to a person.
- It only covers text you send through it. If another part of your app calls the AI
  directly, nothing is hidden.
- It does not save the real values. They stay in memory and are gone when the page
  reloads.
- It can't stop a bad browser extension, or a hacked package in your app, from reading
  the real values.
- It can't control what the AI company does with the text.
- It takes at most 512 KiB of text at a time.

## Learn more

- [Guide to every feature](docs/API.md), including a signed record of what was sent
- [What it finds, and what it misses](docs/DETECTION.md)
- [How it works](docs/ARCHITECTURE.md)
- [Run the browser demo](docs/QUICKSTART.md)
- [Work on the code](docs/GETTING_STARTED.md) and [how to contribute](CONTRIBUTING.md)
- [What changed in each version](CHANGELOG.md)
- [Report a security problem](SECURITY.md)

[MIT license](LICENSE). The detection patterns are adapted from Microsoft Presidio
(also MIT).
