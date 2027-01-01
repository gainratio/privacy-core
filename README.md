# @gainratio/privacy-core

Hides card numbers, emails and ID numbers before text goes to an AI, then puts them back in the answer.

[![CI](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml/badge.svg)](https://github.com/gainratio/privacy-core/actions/workflows/dagger.yml)
[![npm](https://img.shields.io/npm/v/@gainratio/privacy-core)](https://www.npmjs.com/package/@gainratio/privacy-core)
[![License](https://img.shields.io/github/license/gainratio/privacy-core)](LICENSE)

**[Website](https://privacy.gainratio.com/)** · **[Examples](https://privacy.gainratio.com/examples/)** · **[Guide](docs/API.md)** · **[How it works](docs/ARCHITECTURE.md)**

Say your app has an "ask the AI about this" button. People paste in whatever they
have: a bank statement, a bill, an email from a customer. It is full of card
numbers, account numbers and email addresses. If you send it as it is, the AI
company gets all of it.

This TypeScript library goes in your app, just before the call to the AI. It swaps
each of those values for a label, such as `[CARD_1]`. Your app shows the person
exactly what will be sent, and they say yes. When the answer comes back, the real
values are put back in. In a web page this all happens on the person's own device, so
the AI company gets the label and not the number behind it.

## Try it

You need Node 22.13 or newer. You don't need an account or an API key.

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
can't recognize people's names, so a person has to read the text before it goes.
You can't leave that step out by accident. Sending text nobody approved is a
TypeScript error, and it is refused again when the code runs.

This example does not contact a real AI. When you are ready for that, see
[Calling a real model](docs/API.md#calling-a-real-model). You can also
[click through a demo in your browser](docs/QUICKSTART.md):

![The demo: a made-up bank statement, each value next to its label, the text that will be sent, and the answer with the real values put back](docs/assets/live-demo.gif)

## When to use it

Use it when people paste private text into your app and you want the numbers hidden
before an AI sees them. Use something else if you need:

- **Names, places and many more types:**
  [Microsoft Presidio](https://github.com/microsoft/presidio), if you can run a
  Python service.
- **A check inside a Python server that already sits in front of your AI:**
  [LLM Guard](https://github.com/protectai/llm-guard).
- **The widest detection, and you don't mind sending the raw text to another
  company:** a hosted data-loss-prevention service.

## What it does not do

- It does not find names, addresses or anything else in plain words. It finds cards,
  emails, US phone and Social Security numbers, international bank account numbers
  (IBANs), dollar amounts, US dates, and account and routing numbers that say what
  they are. [See the exact list](docs/DETECTION.md).
- It does not make text anonymous. The words around the labels can still point to a
  person.
- It does not save anything. The real values stay in memory and are gone when the
  page reloads.
- It can't protect a device that is already compromised. A bad browser extension or
  a hacked dependency can read the real values in memory.
- It has no say in what the AI company does with the text it gets.
- It takes up to 512 KiB of text at a time. Split anything longer.

## Learn more

- [Guide](docs/API.md): every feature, including signed records of what was sent and
  what was blocked.
- [What it finds](docs/DETECTION.md): every format, and the ones it misses.
- [How it works](docs/ARCHITECTURE.md): the design, the security model and the limits.
- [Browser demo](docs/QUICKSTART.md): run it, or connect it to a real AI.
- [Work on the code](docs/GETTING_STARTED.md), [how to contribute](CONTRIBUTING.md)
  and [what changed in each version](CHANGELOG.md).
- [Report a security problem](SECURITY.md).

MIT licensed. See [LICENSE](LICENSE). The detection patterns are adapted from
Microsoft Presidio, which is also MIT licensed.
