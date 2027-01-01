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
the private values it recognizes for labels, such as `[CARD_1]`. Your app shows the
person exactly what will be sent and asks for a yes. When the answer comes back, the
library puts the real values back in. In a web page the swapping happens on the
person's own device, so the AI company gets the label and not the number behind it.

## Try it

You need Node 22.13 or newer, but no account and no API key.

```bash
mkdir try-privacy && cd try-privacy && npm init -y && npm install @gainratio/privacy-core
```

Save this as `try.mjs`:

```js
import {
  approve,
  guardedProvider,
  NoLLMProvider,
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

// 2. A person reads that line and says yes. The second argument is your log.
const payload = approve(pending, () => {});

// 3. Send it. NoLLMProvider is a stand-in that works offline.
const ai = guardedProvider(new NoLLMProvider());
const reply = (await ai.complete(payload)).redactedText.split("\n")[1];
console.log("AI replies:", reply);

// 4. Put the real values back.
console.log("you see:   ", rehydrate(reply, vault, payload.vaultRef));
```

Run `node try.mjs`. You should see:

```text
will send:  Maria Lopez asked: refund [AMOUNT_1] to card [CARD_1] and email [EMAIL_1].
AI replies: I reviewed your statement. It referenced 3 redacted value(s): [AMOUNT_1], [CARD_1], [EMAIL_1].
you see:    I reviewed your statement. It referenced 3 redacted value(s): $482.10, 4242 4242 4242 4242, maria@example.com.
```

The amount, the card and the email were swapped. **The name was not.** The library
can't recognize people's names, so someone has to read the text before it goes.

In your own app, show that first line to the person, and call `approve` only when
they say yes. The library can't tell whether anyone really read it, but it refuses
text that never went through `approve`. Then replace `NoLLMProvider` with
[your own call to the AI](docs/API.md#calling-a-real-model).

This is that step in the [browser demo](docs/QUICKSTART.md):

![Each private value next to its label, the exact text that will be sent, and a button to approve it](docs/assets/review-step.png)

## When to use it

Use it when people paste private text into your app and you want the numbers hidden
from the AI. Use something else if you need:

- **Names, places and many more types:**
  [Microsoft Presidio](https://github.com/microsoft/presidio), if you can run a
  Python service.
- **This kind of check inside a Python server:**
  [LLM Guard](https://github.com/protectai/llm-guard).
- **The widest detection, if you don't mind sending the raw text to another company:**
  a hosted data-loss-prevention service.

## What it does not do

- It does not find names, addresses or anything else in plain words. (Three names and
  five shops are built in for the demo.) It finds cards, emails, US phone and Social
  Security numbers, international bank account numbers (IBANs), dollar amounts, US
  dates, and numbers written after "Account number:" or "Routing number:".
  [See the exact list](docs/DETECTION.md).
- It hides everything on that list. You can't switch a kind off, so the AI can't
  add up amounts or compare dates.
- It only covers text you send through it. If another part of your app calls the AI
  directly, nothing is hidden.
- It does not make text anonymous. The words around the labels can still point to a
  person.
- It does not save anything. The real values stay in memory and are gone when the
  page reloads.
- It can't protect a hacked device. A bad browser extension or a hacked package in
  your app can read the real values in memory.
- It has no say in what the AI company does with the text it gets.
- It takes up to 512 KiB of text at a time. Split longer text between paragraphs.

## Learn more

- [Guide to every feature](docs/API.md), including a signed record of what was sent
- [What it finds, and what it misses](docs/DETECTION.md)
- [How it works](docs/ARCHITECTURE.md), and what it can't protect you from
- [Run the browser demo](docs/QUICKSTART.md)
- [Work on the code](docs/GETTING_STARTED.md) and [how to contribute](CONTRIBUTING.md)
- [What changed in each version](CHANGELOG.md)
- [Report a security problem](SECURITY.md)

MIT licensed. See [LICENSE](LICENSE). The detection patterns are adapted from
Microsoft Presidio (also MIT).
