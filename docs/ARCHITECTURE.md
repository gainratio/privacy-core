# Architecture

This page explains how the library hides private values, what the tests prove, and what
it can't protect you from. You don't need it to use the library. For that, see
[Using the library](API.md).

In short: a fixed set of patterns and number checks finds card numbers, IBANs, SSNs,
email addresses, phone numbers, amounts, dates, and the numbers after "Account number:" and
"Routing number:", if they are written in a way it knows. It does not use AI to find them.
Each value is swapped for a label such as `[CARD_1]`, and the real value is kept in memory,
in a table called the vault. Your app shows a person the text. Only after they approve it
will the library pass it to an AI provider, and TypeScript refuses to compile code that
passes raw text instead. When the answer comes back, the labels are swapped for the real
values on the same machine.

The patterns don't find names or other plain words. The [full list](DETECTION.md) says
exactly what they find. The person reading the text has to catch the rest.

There is also a clickable map of the code. Clone the repo and open
[`docs/architecture/index.html`](architecture/index.html) in a browser.

```mermaid
flowchart TD
    subgraph device["Your device — the values it recognizes stay here"]
        raw["Raw text<br/>bank statement, medical note, contract"]
        redact["redactForEgress()<br/>the vault keeps the real value;<br/>the text gets a placeholder like [CARD_1]"]
        approve["approve()<br/>you review the proposal and an audit entry is written —<br/>only this step mints a RedactedPayload"]
        rehydrate["rehydrate()<br/>swaps the placeholders back to real values<br/>and shows you the restored reply"]
    end
    subgraph wire["Across the network"]
        provider["LLM provider<br/>accepts a RedactedPayload and nothing else —<br/>passing a raw string is a compile error, not a runtime check"]
    end
    raw --> redact
    redact --> approve
    approve -->|"the approved text"| provider
    provider -->|"redacted reply"| rehydrate
```

## The flow, in one pass

1. **`detect()`** (`src/detect/`) scans the text with deterministic rules: Presidio-style
   regex patterns, checksum and issuance-rule validators (Luhn for cards, mod-97 for
   IBANs, SSA rules for unseparated 9-digit SSNs), and finance/name dictionaries.
   See the [coverage table](DETECTION.md) for the exact set.
   The text is read twice: as it is, and normalized, where digits from any script are
   0 to 9 and a written-out `\n` is a line break. Both readings have the same length, so a
   position in one is the same position in the other.
   Every CARD and IBAN rule is gated by a checksum. One rule each takes the layouts people
   print and type: for a card with any one separator, for an IBAN in any case and only at
   the country's ISO 13616 length. One each is the looser rule of v0.2.2, kept for every
   other layout. They are tried at every start, so a card right after another number is
   still found. Only the end of an order number like `112-3456789-1234567` is no start for
   the loose card rule. When a validator rejects a greedy match (a card followed by `12/27`),
   the longest part of it that ends at a separator and passes the check is taken
   instead. Two more rules take a card with any marks after a label such as `Card:`, and one
   with wide gaps, or over the end of a line, right after any other word.
   Once a number is found, every other copy of it is found too, without its label, stuck
   to a word, and with gaps of up to three characters. Overlapping spans are MERGED into
   their union — the earlier span's type is kept and its value becomes the
   union's exact text — so an overlap can only widen what is redacted, never
   uncover a neighbour. On an exact tie, `RULES` order picks the type, which is
   why the label-gated ROUTING/ACCOUNT rules are listed before the bare-digit
   SSN rule.
2. **`redactForEgress()`** (`src/redact.ts`) writes each detected value into the
   **`Vault`** (`src/vault.ts`) and replaces it with a stable typed placeholder —
   `[CARD_1]`, `[NAME_2]`; the same value always gets the same token. It returns a
   **branded `PendingRedaction`** — a review *proposal*, not yet sendable.
3. **`approve()`** (`src/egress.ts`) is the explicit review step: it converts a
   pipeline-minted `PendingRedaction` into the sendable **`RedactedPayload`**. The
   audit sink is **required**, so no approval is silent — and even a zero-detection
   result must pass through here; nothing is sendable by default.
4. **The Egress Guard** (`src/egress.ts`) is the enforcement point: `LlmProvider.complete()` accepts
   only `RedactedPayload`. A raw `string` is not assignable, so leaking raw text to a
   provider fails at `tsc` time, not in code review. `assertApproved` re-checks the
   capability at runtime; the one escape hatch, `unsafeBypass`, must emit an `AuditEntry`.
5. **Providers** (`src/providers/`) send the approved text and nothing else from your app.
   `makeProvider()` picks `OpenRouterProvider` (OpenAI-compatible) when an API key is
   configured, else `NoLLMProvider`, an offline stand-in, so the whole loop runs cold.
6. **`rehydrate()`** (`src/rehydrate.ts`) walks the reply's placeholders and restores
   real values from the vault — locally, after the response arrives, bound to the
   payload's vault so a wrong-vault restore fails closed.

## Module map — 1:1 with `src/`

| Module | Role |
|---|---|
| `src/index.ts` | Public API barrel — the production surface, nothing else |
| `src/types.ts` | Shared domain types (`EntityType`, `Span`, `AuditEntry`, …) |
| `src/egress.ts` | The enforcement point: branded `RedactedPayload`, `LlmProvider`, `unsafeBypass` |
| `src/egressReceipt.ts` | Signs allow/deny decisions into receipts — opt-in, when `guardedProvider` is given a governance context (hash of the text only) |
| `src/errors.ts` | Typed fail-closed errors |
| `src/redact.ts` | `redactForEgress` — the only legitimate payload constructor |
| `src/rehydrate.ts` | Local restore of real values after the reply |
| `src/vault.ts` | `Vault` — reversible token↔value map (in-memory, v0) |
| `src/detect/detector.ts` | `detect()` — runs patterns + dictionaries over both readings, retries checksum-rejected matches shorter, finds other copies of a number, merges overlaps into their union |
| `src/detect/normalize.ts` | The second reading: the same text, position by position, in the spelling the rules are written for |
| `src/detect/patterns.ts` | The list of all rules, in order of priority, and the short lists of shops and names |
| `src/detect/kinds/` | The rules themselves, one file for each kind of value: `card.ts`, `email.ts`, `phone.ts`, … |
| `src/detect/rule.ts` | `Rule` — a pattern, and a checksum if the kind has one |
| `src/detect/labelled.ts` | `labelled()` — a number that is private because of the word in front of it |
| `src/detect/pieces.ts` | Small pieces of pattern that several kinds share |
| `src/detect/checksums.ts` | Luhn (cards), IBAN mod-97, SSA issuance rules (unseparated SSNs) |
| `src/providers/factory.ts` | `makeProvider` — OpenRouter or the offline stand-in |
| `src/providers/nollm.ts` | `NoLLMProvider` — offline stand-in, no API key needed |
| `src/providers/openrouter.ts` | `OpenRouterProvider` — OpenAI-compatible chat/completions |
| `src/testing.ts` | `SYNTHETIC_STATEMENT` fixture — via the `./testing` subpath only |

## Design rules

- **Deterministic core, bounded inference.** The detection spine is pure
  regex/checksum/dictionary — same input, same spans, testable offline. The contextual
  NER tier that would widen recall is a deferred, off-by-default adapter (see the
  roadmap below).
- **Bounded redaction.** `redactForEgress` rejects inputs over
  `MAX_REDACTION_INPUT_BYTES` (512 KiB UTF-8) before detector or vault work, and the last
  check reads the output once, however many values were hidden. So a hostile paste cannot
  freeze the page.
- **Bounded provider I/O.** `OpenRouterProvider` aborts requests after
  `DEFAULT_OPENROUTER_TIMEOUT_MS` (30 seconds) and streams responses through
  `DEFAULT_OPENROUTER_MAX_RESPONSE_BYTES` (1 MiB) before parsing JSON.
- **A payload is earned, not forged.** The brand factory (`mintPendingRedaction`) is not
  exported from the barrel; test fixtures live behind `@gainratio/privacy-core/testing`.
- **The guarantee is tested at the wire.** The Playwright e2e intercepts the real
  outbound request and asserts only placeholders cross — the same proof a user gets
  from the browser's network tab.
- **v0 vault is in-memory by design.** It clears on reload; nothing sensitive is
  persisted. The encrypted IndexedDB vault is a labeled roadmap item, not an implied
  feature.

## Security and trust model

- **Verified:** every payload a provider receives was minted by `approve()`, or by
  `unsafeBypass`, which always writes an audit entry. TypeScript checks
  that at build time (a branded type), and `assertApproved()` checks it again at run time by
  object identity in a module-private registry. Optional receipts are Ed25519-signed with your
  key via [`@gainratio/avow`](https://www.npmjs.com/package/@gainratio/avow) and verifiable with
  your public key.
- **Refuses rather than warns:** an unapproved or hand-built payload (`UnapprovedPayloadError`,
  before any network call); input over 512 KiB (`InputTooLargeError`, before detection); input
  that already contains label-shaped text (`PlaceholderCollisionError`); a recognized value that
  would still appear in the output (`ResidualValueError`); rehydrating with the wrong vault
  (`VaultMismatchError`); a missing API key without an explicit offline opt-in
  (`MissingApiKeyError`); an OpenRouter reply that is late, too large or malformed.
  `unsafeBypass` exists, and always writes an audit entry.
- **Not protected:** anything outside [the recognized table](DETECTION.md)
  (names, places, free text); re-identification from context; a compromised device, browser
  extension, cross-site-scripting bug or dependency, which can read the in-memory vault and a
  browser-held signing key; and whatever the AI provider does with the labeled text. Details:
  [what this does not protect you from](#what-this-does-not-protect-you-from).
- **Verify a release:** releases are published from CI with npm provenance (an SLSA build
  attestation linking the tarball to this repository's workflow). 0.3.1 was the first under
  `@gainratio/privacy-core` (0.3.0 and older were `@edgeproc/privacy-core`); 0.3.2 is the
  current release. Check one with
  `npm view @gainratio/privacy-core@0.3.2 dist.attestations` and, in a project that installed
  it, `npm audit signatures`.

See [SECURITY.md](../SECURITY.md) for reporting a vulnerability.

## What this proves / what it does not prove

| Claim | Backed by |
| --- | --- |
| In the demo, every recognized value crosses the network as a label | `pnpm test:e2e` drives the browser demo in real Chromium, intercepts the outbound request, and fails if any private value from the demo's text is in it ([`e2e/`](../e2e/)) |
| Every example in [the detection table](DETECTION.md) is hidden or sent, just as the table says | [`test/readme.contract.test.ts`](../test/readme.contract.test.ts) |
| Twelve common formats never reach the network | [`test/detector-completeness.test.ts`](../test/detector-completeness.test.ts) |
| Nothing v0.2.2 redacted stops being redacted | [`test/v022-recall-floor.test.ts`](../test/v022-recall-floor.test.ts) (a frozen copy of the v0.2.2 recognizers) |
| Nothing the published 0.3.2 redacts stops being redacted | [`test/v032-recall-floor.test.ts`](../test/v032-recall-floor.test.ts) (that package itself, installed from npm, on 40,000 lines of random text) |
| A raw string cannot reach a provider | [`test/brand-compile-proof.test.ts`](../test/brand-compile-proof.test.ts) and `pnpm build` |
| Large input stays fast: 512 KiB of daily prices, or of text built to slow down any of the rules, is redacted in under 1.5 s of processor time (about half a second for the slowest, on a Mac with Node 24) | [`test/detection-regressions.test.ts`](../test/detection-regressions.test.ts), timed outside coverage instrumentation |
| The ways to write a value that the table calls hidden never reach the network, in a real browser | `pnpm test:e2e` pastes 252 made-up examples into the demo and compares the request with what may be sent |
| Tables of ordinary numbers lose no more than with 0.3.2, with the exceptions the [detection page](DETECTION.md#hidden-by-mistake) names | [`test/ordinary-tables.test.ts`](../test/ordinary-tables.test.ts) (the same package, on 12,000 random tables) |
| Every source line and branch is exercised | Vitest coverage thresholds pinned at 100% in `pnpm gate` |

It does **not** prove: that anything outside the recognized table is caught (it is not); that
the redacted text is anonymous; that a compromised device, browser extension or dependency
cannot read the in-memory vault; or anything about what the AI provider does with the labeled
text it receives.

## Limitations & roadmap

### What this does not protect you from

Read this before you trust it with anything that matters. Over-claiming privacy
is worse than claiming none.

- **It only hides what it recognizes**, and that is exactly what
  [the detection page](DETECTION.md) lists. It will miss an oddly
  formatted account number, an unusual name, a kind of private data nobody wrote
  a rule for. The built-in name list is three demo names; general name detection
  is not shipped. **That is why you review the outgoing text before it goes.** A
  human catching a miss is the actual guarantee; the tool's job is to make the
  text you're about to send visible and approvable, not to promise it caught
  everything.

- **Redaction input is bounded.** `redactForEgress` accepts at most 512 KiB of
  UTF-8 text (`MAX_REDACTION_INPUT_BYTES`). Larger input fails closed with
  `InputTooLargeError` before detection, vault writes, or audit callbacks. Split
  a large document into reviewed sections rather than raising this limit in an
  untrusted browser path.

- **Hiding names is not the same as being anonymous.** Even with every name and
  number stripped, the shape of the text can identify you: "$482.10, the word
  *insurance*, early January" can point at one person with no identifier left in
  it. This reduces direct leakage of identifiers. It does not make data
  anonymous, and it will not stop someone deliberately trying to re-identify you.

- **The vault is in memory and clears on reload.** Your real values are held in
  ordinary process/tab memory for the length of the session, by design in this
  version. An encrypted stored vault is on the roadmap, not shipped.

- **Browser key custody is same-origin, not hardware-backed.** Signing keys held
  in a browser are protected by the browser's same-origin rules and nothing
  stronger. Anything that can run code on your origin — a malicious extension, a
  cross-site scripting bug, a compromised dependency — can reach them. There is
  no secure element or OS keychain involved.

- **The OpenRouter adapter has bounded network resources.** Each request has a
  30-second end-to-end deadline and accepts at most a 1 MiB UTF-8 response by
  default. Override `timeoutMs` or `maxResponseBytes` in `OpenRouterConfig` only
  when your host has a deliberate, tested budget; timeout and overflow failures
  are typed and fail closed.

If any of those limits are unacceptable for what you're doing, this is the wrong
tool. Say so out loud rather than working around it.

### Shipped and planned

**Shipped (v0.3.2):** on-device detection of the formats in
[the recognized table](DETECTION.md); reversible labels and local restore; the
approve step; the build-time and run-time egress guard; opt-in signed receipts; the offline
stand-in and OpenRouter providers; an in-memory vault.

**Planned (not shipped):**

- An encrypted stored vault (AES-GCM + passphrase KDF over IndexedDB). Today's vault is
  in-memory and clears on reload.
- Contextual name/place detection to widen recall past the fixed ruleset, as an optional,
  off-by-default adapter.
- Durable audit and receipt storage — the sinks are wired today; persistence is not.
- More domain rule packs (medical, legal, HR, identity), and generalization modes (amount
  bucketing, date coarsening) that would start to address the anonymity limit.

## Credits

Recognizer patterns are ported from Microsoft Presidio (MIT). The redact/restore vault design follows LLM Guard's `Anonymize`/`Vault` (MIT), reimplemented here in TypeScript.
