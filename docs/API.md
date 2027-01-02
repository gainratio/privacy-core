# Using the library

This page shows how to use each part of the library, with code you can copy: hide
private values and put them back, call a real AI, and keep a signed record of what was
sent. At the end is a list of every function and setting. New here? Try the example in
the [README](../README.md) first.

The examples were last run on 2027-01-01 against version 0.3.2 from npm.

## Install

```bash
npm install @gainratio/privacy-core     # or: pnpm add / yarn add
```

It works in Node 22.13 or newer, and in the browser with any modern bundler. The browser
tests run in Chromium. It is ES modules only, so use `import`, not `require`. It brings
three packages with it: [`@gainratio/avow`](https://www.npmjs.com/package/@gainratio/avow),
which signs the optional [receipts](#receipts-a-record-of-what-was-allowed-and-what-was-blocked),
and the two that avow needs, `@noble/ed25519` and `canonicalize`.

Before version 0.3.1 the package was called `@edgeproc/privacy-core`.

## The full loop, step by step

This is a longer version of the README's example, with a log that shows each step. You
need [Node](https://nodejs.org) 22.13 or newer, and no API key or account. Save this as
`example.mjs` in an empty folder:

```js
import {
  approve,
  guardedProvider,
  NoLLMProvider,
  redactForEgress,
  rehydrate,
  Vault,
} from "@gainratio/privacy-core";

const statement =
  "Maria Lopez, card 4242 4242 4242 4242, was charged $482.10 at Corner Bakery on 01/14/2026.";

const vault = new Vault(); // remembers the real values, in memory, on this machine
const log = (entry) => console.log("[log]", entry.kind, entry.placeholders);

// 1. Swap the private values for labels. Nothing can be sent yet.
const pending = await redactForEgress(statement, vault, log);
console.log("will send:", pending.redactedText);

// 2. In a real app, wait for a click here. Only now can it be sent.
const payload = approve(pending, log);

// 3. Send it. NoLLMProvider is a stand-in that works offline.
const reply = await guardedProvider(new NoLLMProvider()).complete(payload);
console.log("AI replies:", reply.redactedText);

// 4. Put the real values back, on this machine.
console.log("you see:", rehydrate(reply.redactedText, vault, payload.vaultRef));
```

Then:

```bash
npm install @gainratio/privacy-core && node example.mjs
```

That prints:

```text
[log] redact [ '[CARD_1]', '[AMOUNT_1]', '[DATE_1]' ]
will send: Maria Lopez, card [CARD_1], was charged [AMOUNT_1] at Corner Bakery on [DATE_1].
[log] approve [ '[CARD_1]', '[AMOUNT_1]', '[DATE_1]' ]
AI replies: Summary (offline echo — no API key set):
I reviewed your statement. It referenced 3 redacted value(s): [CARD_1], [AMOUNT_1], [DATE_1].
The first flagged value, [CARD_1], is the one to check.
(Set OPENROUTER_API_KEY + VITE_USE_OPENROUTER=1 to call a real model via the dev proxy.)
you see: Summary (offline echo — no API key set):
I reviewed your statement. It referenced 3 redacted value(s): 4242 4242 4242 4242, $482.10, 01/14/2026.
The first flagged value, 4242 4242 4242 4242, is the one to check.
(Set OPENROUTER_API_KEY + VITE_USE_OPENROUTER=1 to call a real model via the dev proxy.)
```

From the next version: the stand-in's answer is shorter. It says that it is a stand-in, and
which labels it got.

The name and the bakery went out as they are. The library doesn't know them, and only a
person who reads the text can catch that. That is what step 2 is for. `redactForEgress`
gives you text to check, and nothing can be sent until `approve` is called, even when
nothing private was found. Call it only after someone has read the text, because the
library can't tell whether anyone did.

To swap the offline stand-in for a real model, see
[Calling a real model](#calling-a-real-model). For a signed record of what was sent and
what was blocked, see
[Receipts](#receipts-a-record-of-what-was-allowed-and-what-was-blocked).

## Sending unapproved text is a compile error

TypeScript won't compile code that hands plain text to a provider. Providers accept only
the type that `approve` returns, so this:

```ts
import { NoLLMProvider } from "@gainratio/privacy-core";

const provider = new NoLLMProvider();
await provider.complete("my card is 4242 4242 4242 4242");
```

fails before it ever runs:

```text
oops.ts(4,25): error TS2345: Argument of type 'string' is not assignable to parameter of type 'RedactedPayload'.
  Type 'string' is not assignable to type 'Branded<"RedactedPayload">'.
```

There is one way around it, `unsafeBypass`. You have to call it by name, give a reason,
and pass it your log. And all of this covers only text you send through the library. A
`fetch` straight to the AI somewhere else in your app is not checked.

TypeScript's brand disappears at runtime, so the same guarantee is enforced a
second way: every approved payload is registered by object identity, and
`assertApproved()` rejects a hand-built or spread-cloned look-alike before any
network call — that's the `UnapprovedPayloadError` in the receipts example
below. `pnpm build` re-proves the compile-time half on every build.

## Receipts: a record of what was allowed and what was blocked

Receipts are **opt-in**. Hand `guardedProvider` a governance context — a
provider name, your signing key, and an `onReceipt` callback — and from then on
every decision it makes is signed into a **receipt**: a small record saying
"text with this fingerprint was allowed (or refused) to go to this provider",
signed with your key. Refusals are recorded too, so a blocked send can't just
vanish. A receipt never contains the text itself, only a SHA-256 hash of it.

Omit that argument and you get exactly the same redaction and the same
fail-closed guard — just no receipt. Turn receipts on when you need to prove
afterwards what left the device; leave them off when you don't.

Receipts are tamper-evident records, not replay-prevention tokens. The signed
Avow envelope is deterministic, so two identical decisions produce identical
receipts; a downstream audit store must track receipt occurrences if it needs
to count sends rather than only verify their content.

Signing and verifying live in `@gainratio/avow`, so add it alongside:
`npm install @gainratio/avow`.

```js
import { generateSeedHex, publicKeyHex, verifySignature } from "@gainratio/avow";
import {
  approve,
  guardedProvider,
  NoLLMProvider,
  redactForEgress,
  Vault,
} from "@gainratio/privacy-core";

const seedHex = generateSeedHex(); // your signing key, generated on this device
const receipts = [];

const provider = guardedProvider(new NoLLMProvider(), {
  provider: "offline-echo",
  seedHex,
  onReceipt: (r) => receipts.push(r),
});

const vault = new Vault();
const pending = await redactForEgress("Card on file: 4242 4242 4242 4242", vault);
await provider.complete(approve(pending, () => {}));

// A payload the guard never approved is refused — and the refusal is recorded too.
// (In TypeScript this call wouldn't even compile; plain JS shows the runtime half.)
await provider
  .complete({ redactedText: "raw card 4242 4242 4242 4242", vaultRef: { id: "x" } })
  .catch((err) => console.log("refused:", err.constructor.name));

for (const r of receipts) console.log(r.payload);

// Anyone holding your public key can check the receipts were not edited later.
await verifySignature(receipts[0], await publicKeyHex(seedHex));
console.log("\nsignature check: passed");
```

```text
refused: UnapprovedPayloadError
{
  action: 'llm.egress',
  provider: 'offline-echo',
  args_digest: 'sha256:091a3728dd5622843e14ffb925abcec1bd1cb5ad6461154ab0893b68f63d50b1',
  decision: 'allow',
  detector_version: '2'
}
{
  action: 'llm.egress',
  provider: 'offline-echo',
  args_digest: 'sha256:6726c6222d515ab998abb62680724ca993157f40a9021ab0643d0e967f4b417b',
  decision: 'deny',
  detector_version: '2'
}

signature check: passed
```

**Store a receipt as it is.** If you keep your own data with it, such as a database
id, put it around the receipt and not into it. avow 0.7.0 refuses a receipt with a
field it doesn't know.

**Receipts stored by 0.2.x.** They have no `schema` field. avow's
`verifySignature` accepts them as they are, so you do not need privacy-core to
verify them. Use `verifyEgressReceipt(receipt, publicKey)` when you also want to
know which kind you have: it runs the full check and returns `{ legacy: true,
compat: "pre-v1-schema" }` for a receipt with no `schema` field and
`{ legacy: false }` for a current one. A receipt with any other `schema` value is
rejected. The `legacy` flag is advisory only: `schema` is not part of the signed
payload, so anyone holding a receipt can add or remove the field without
breaking the signature. Do not base a trust decision on it.

**What a receipt is worth, precisely.** A signature proves a record has not been
altered *since it was signed*. It says nothing about whether the machine that
signed it was already compromised at the time. If an attacker controls the host,
they can make it sign a true-looking record of a decision you never wanted.
Receipts give you tamper-evidence after the fact, not a trustworthy host.

## Calling a real model

`NoLLMProvider`, used in the examples here, only pretends to be an AI. To use a real
one, put one of these in its place. The rest of your code stays the same. For a chat, see
how to [send the earlier messages along](QUICKSTART.md#send-earlier-chat-messages-along).

### Your own call

Write an object with one function, `complete`. It gets the approved text, sends it
however you like, and returns the answer. This one calls a route on your own server:

```js
import { guardedProvider } from "@gainratio/privacy-core";

export const ai = guardedProvider({
  async complete(payload) {
    // A route on your own server, which adds the AI key and calls the AI.
    const response = await fetch("/api/ask-ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: payload.redactedText }),
    });
    if (!response.ok) throw new Error(`The AI call failed: ${response.status}`);
    const { answer } = await response.json();
    return { redactedText: answer };
  },
});
```

Use this in a web page. Your server adds the AI key, so the key never reaches the
browser. In your instructions to the AI, ask it to copy labels such as `[CARD_1]` exactly
as they are.

### OpenRouter, or another service with the same kind of API

[OpenRouter](https://openrouter.ai) gives you many AI models behind one key. This goes in
code that runs on your server:

```js
import { guardedProvider, OpenRouterProvider } from "@gainratio/privacy-core";

export const ai = guardedProvider(
  new OpenRouterProvider({
    apiKey: process.env.OPENROUTER_API_KEY,
    model: "openai/gpt-4o-mini",
  }),
);
```

Many services accept the same requests as OpenAI's "chat completions" API. To use one of
those, add its address as `endpoint` and its model name as `model`.

`OpenRouterProvider` always tells the AI that it is a personal finance assistant and that
it must reuse the labels. If your app is about something else, write your own call instead.

### If the AI gets a label wrong

- If it makes one up, such as `[CARD_9]`, `rehydrate` throws an
  `UnresolvedPlaceholderError`.
- If it writes one differently, such as `[CARD 1]`, nothing is put back, and the person
  reads the AI's words as they are.
- If it mixes up two real labels, the wrong person's number is put back and nothing warns
  you. Use a new `Vault` for each person. Then a wrong label can only bring back something
  from that person's own text.

Both calls above are run by this repo's tests with a stand-in for the AI. They have not
been run against a paid AI service.

## See it in a browser

Clone this repo and run the demo:

```bash
pnpm install && pnpm demo   # then open http://localhost:5173
```

![The demo: pasted text at the top, then the exact text that will be sent, then the answer with the real values put back.](assets/demo.png)

Nothing is sent until you click **Approve & send**. Without an API key nothing is sent even
then, because the demo writes the answer itself. With [a key set](QUICKSTART.md#call-a-real-model),
open your browser's network tab and watch the request: every value the library recognized
goes out as a label.

`pnpm test:e2e` checks the same thing without you. It drives the demo in Chromium, catches
the request, and fails if any private value in the demo's text is in it.

[Run the browser demo](QUICKSTART.md) has the details, including how to connect the demo
to OpenRouter.

## Public API

Everything `src/index.ts` exports, and nothing more:

| Export | Kind | Role |
|---|---|---|
| `detect` | fn | deterministic identifier span detection |
| `approve` | fn | explicit review step → mints the sendable payload (audit sink required) |
| `assertApproved` | fn | runtime half of the guard — rejects unminted payloads |
| `guardedProvider` | fn | wrap a provider so the runtime guard runs at one chokepoint — plus receipts if given a governance context |
| `LlmProvider` | interface | provider contract — accepts only `RedactedPayload` |
| `PendingRedaction` | type | a redaction proposal awaiting explicit review — not yet sendable |
| `RedactedPayload` | type | the branded egress type |
| `unsafeBypass` | fn | the explicit, audited escape hatch |
| `buildEgressSubject` | fn | build the signed subject (hash of redacted text, decision, provider) |
| `contentHash` | fn | the canonical hash a verifier recomputes `args_digest` with |
| `DETECTOR_VERSION` | const | version tag for the detector ruleset, recorded in each receipt |
| `EgressDecision` | type | the guard's verdict on one egress attempt — allow or deny |
| `EgressGovernance` | interface | how a guarded provider seals its decisions (signer seed + receipt sink) |
| `EgressSubject` | type | the signed, hash-only record of one egress decision |
| `EgressSubjectInput` | interface | what the caller supplies to build an `EgressSubject` |
| `sealEgressReceipt` | fn | sign one egress decision into a receipt |
| `verifyEgressReceipt` | fn | verify a stored receipt against a pinned key; also accepts 0.2.x receipts that have no `schema` field |
| `StoredEgressReceipt` | type | a receipt as stored: `schema` is optional so 0.2.x receipts fit |
| `EgressReceiptVerification` | type | verify result: `{ legacy: false }`, or `{ legacy: true, compat: "pre-v1-schema" }` for a 0.2.x receipt |
| `makeProvider` | fn | config-driven provider selector |
| `ProviderConfig` | interface | host-supplied config (API key, model, endpoint, timeout and response budget) for `makeProvider` |
| `SelectedProvider` | interface | the provider `makeProvider` picked, plus a label for the UI |
| `NoLLMProvider` | class | offline stand-in for the AI |
| `OpenRouterConfig` | interface | config for `OpenRouterProvider` (API key, model, endpoint, timeout and response budget) |
| `OpenRouterProvider` | class | OpenAI-compatible provider |
| `DEFAULT_OPENROUTER_TIMEOUT_MS` | const | default OpenRouter deadline (30 seconds) |
| `DEFAULT_OPENROUTER_MAX_RESPONSE_BYTES` | const | default OpenRouter response cap (1 MiB UTF-8) |
| `MAX_REDACTION_INPUT_BYTES` | const | UTF-8 input budget enforced before detection (512 KiB) |
| `redactForEgress` | fn | detect → vault-write → brand → a `PendingRedaction` proposal |
| `rehydrate` | fn | restore real values locally from placeholders |
| `AuditEntry` | type | one append-only audit record — a discriminated union of the three below |
| `RedactAuditEntry` | interface | audit record for a redact step |
| `ApproveAuditEntry` | interface | audit record for an approve step |
| `UnsafeBypassAuditEntry` | interface | audit record for an explicit unsafe-bypass |
| `AuditSink` | type | the audit callback signature callers supply to `approve`/`unsafeBypass` |
| `EntityType` | type | the identifier categories the detector recognizes (CARD, SSN, EMAIL, ...) |
| `RedactedResponse` | interface | a provider's reply, still in placeholder form until rehydrated |
| `Span` | interface | one detected identifier span (type, value, start, end) |
| `VaultRef` | interface | opaque handle to a vault's token → value mappings |
| `Vault` | class | reversible token↔value map |

Typed fail-closed errors are exported too, all extending the `PrivacyCoreError`
base class: `ForgedPayloadError`, `InputTooLargeError`, `MalformedProviderResponseError`,
`MissingApiKeyError`, `PlaceholderCollisionError`, `ProviderResponseTooLargeError`,
`ProviderTimeoutError`, `ResidualValueError`, `UnapprovedPayloadError`,
`UnresolvedPlaceholderError`, `VaultMismatchError`. From the next version:
`MissingBypassReasonError`.

The brand factory (`mintPendingRedaction`) and the `SYNTHETIC_STATEMENT` fixture
are intentionally **not** on the front door — a payload can be earned, not
forged, and a fixture is never shipped by accident.

## Configuration

The library reads no environment variables; your code passes every setting in.

| Setting | Where | Default | What it changes |
| --- | --- | --- | --- |
| `apiKey` | `OpenRouterConfig` / `ProviderConfig` | — (required for OpenRouter) | the key sent to OpenRouter; keep it server-side (the demo uses a same-origin proxy) |
| `model` | `OpenRouterConfig` / `ProviderConfig` | `openai/gpt-4o-mini` via `makeProvider` | which model answers |
| `endpoint` | `OpenRouterConfig` / `ProviderConfig` | `https://openrouter.ai/api/v1/chat/completions` | any OpenAI-compatible chat/completions URL |
| `timeoutMs` | `OpenRouterConfig` / `ProviderConfig` | `30000` | end-to-end request deadline |
| `maxResponseBytes` | `OpenRouterConfig` / `ProviderConfig` | `1048576` (1 MiB) | largest reply accepted |
| `allowOffline` | `ProviderConfig` | `false` | lets `makeProvider` fall back to the offline stand-in when no key is set |
| `MAX_REDACTION_INPUT_BYTES` | constant | 512 KiB | the most text it takes at once. Larger text is refused, so split it between paragraphs |

The demo app reads `OPENROUTER_API_KEY` and `VITE_USE_OPENROUTER=1` from `examples/demo/.env`
(copy `.env.example`). Secrets are never committed.

