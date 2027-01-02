# Run the browser demo

This page shows how to run the demo on your computer and click through it: paste a
bank statement, see what would be sent, approve it, and read the answer. It also shows
how to connect the demo to a real AI, and how to
[send earlier chat messages along](#send-earlier-chat-messages-along) in your own app. If
you only want a short script to try, use the one in the [README](../README.md).

To see it without installing anything, [watch the
walkthrough](https://open-source.gainratio.com/privacy-core/).

## Run it (no API key needed)

```bash
# You need Node 22.13 or newer. From the repo root:
npm install -g pnpm@11.5.0   # not needed if you have pnpm
pnpm install && pnpm demo
```

Open <http://localhost:5173>. A made-up bank statement is already filled in. You see
the original text and the exact text that will be sent, with every value the library
recognizes replaced by a label like `[CARD_1]`. [This list](DETECTION.md) says what it
recognizes. Click **Approve & send**, and you see the answer with the real values put
back. With no key set, the demo uses an offline stand-in for the AI
(`NoLLMProvider`), so nothing goes over the network. The demo runs this repository's code,
which hides more than 0.3.2.

![The demo, step by step: the made-up statement, each value next to its label, the text that will be sent, the answer with the real values put back, and a send without approval that is refused](assets/live-demo.gif)

The demo hides the name Ada Lovelace and the shops, because a few names and shops are
built in for it. It won't hide the names in your own text. Paste some and see.

Read the text in the middle before you click. That is how you catch what the library
missed.

With [a key set](#call-a-real-model), open the browser's network tab while you click. For
the values it recognized, only the labels go out.

**Stop the demo when you are done** (`Ctrl-C` in that terminal). It holds port
5173, and the e2e suite reuses an already-running server on that port instead of
starting its own. A demo server left over from this section was started WITHOUT
the settings the e2e run needs, so the suite would silently adopt the wrong
server and fail. If a run fails unexpectedly, check the port first:

```bash
lsof -ti tcp:5173   # any output means a server is still up — stop it, then re-run
```

## Call a real model

Copy `.env.example` to `examples/demo/.env`, set `OPENROUTER_API_KEY`, and add
`VITE_USE_OPENROUTER=1`. The demo then sends its requests through the local dev server,
which adds the key, so the key never reaches the browser. The text you approve goes to
OpenRouter, with every value the library recognized replaced by a label.

## Send earlier chat messages along

An AI remembers nothing, so a chat sends the earlier messages along with each new one. Keep
the real messages on the device, and hide the private values in the whole chat each time.
Use one `Vault` for the whole chat. Then a card keeps its label, and the AI can tell that
it's the same one.

```js
import {
  approve,
  guardedProvider,
  redactForEgress,
  rehydrate,
  Vault,
} from "@gainratio/privacy-core";

const vault = new Vault(); // one for the whole chat
const chat = []; // the real messages, on this device only

// This stand-in for the AI prints what it gets. It has two answers.
const answers = ["Yes, [CARD_1] is on file.", "Done: [AMOUNT_1] on [CARD_1]."];
const ai = guardedProvider({
  complete: async (payload) => {
    console.log(`The AI gets:\n${payload.redactedText}\n`);
    return { redactedText: answers.shift() };
  },
});

async function say(message) {
  chat.push(`Me: ${message}`);
  // Hide the private values in the whole chat, not only in the new message.
  const pending = await redactForEgress(chat.join("\n"), vault);
  // In a real app, show pending.redactedText and wait for a click here.
  const payload = approve(pending, () => {});
  const reply = await ai.complete(payload);
  chat.push(`AI: ${rehydrate(reply.redactedText, vault, payload.vaultRef)}`);
}

await say("Is my card 4242 4242 4242 4242 on file?");
await say("Then pay $482.10 with it.");
console.log(`You see:\n${chat.join("\n")}`);
```

Save it as `chat.mjs` in the folder from the [README](../README.md#try-it) and run
`node chat.mjs`. It prints:

```text
The AI gets:
Me: Is my card [CARD_1] on file?

The AI gets:
Me: Is my card [CARD_1] on file?
AI: Yes, [CARD_1] is on file.
Me: Then pay [AMOUNT_1] with it.

You see:
Me: Is my card 4242 4242 4242 4242 on file?
AI: Yes, 4242 4242 4242 4242 is on file.
Me: Then pay $482.10 with it.
AI: Done: $482.10 on 4242 4242 4242 4242.
```

Don't keep the text with the labels instead. The library refuses text that already has a
label like `[CARD_1]` in it. The limit of 512 KiB is for the whole chat.

## Prove it without watching

```bash
pnpm exec playwright install --with-deps chromium   # first time only
pnpm test:e2e
```

This drives the demo in Chromium, catches the request, and fails if any private value from
the made-up bank statement is in it. It saves a screenshot in `test-results/`, which git
ignores.

## Run the full check suite

```bash
pnpm gate
```

Biome lint/format → typecheck → Vitest (with coverage thresholds) → Playwright
e2e → build. CI runs this exact command.
