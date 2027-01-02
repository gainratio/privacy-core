# Getting started for developers

This page is for people who want to change the library itself. It takes you from a fresh
clone to a passing build and your first change. Every command below was run from a fresh
clone on macOS on 25 Sep 2026, and the times are from that run, with a warm pnpm cache.
Only the line that installs pnpm is newer, from 1 Jan 2027. Back to the
[README](../README.md).

## 1. What you need

| Tool | Version | How to get it |
| --- | --- | --- |
| Node.js | 24.x (CI uses 24.16.0; `package.json` allows 22.13+) | [nodejs.org](https://nodejs.org), or `nvm install 24` |
| pnpm | 11.5.0, pinned in `package.json` | `npm install -g pnpm@11.5.0` |
| Chromium for Playwright | whatever `@playwright/test` asks for | `pnpm exec playwright install chromium` (step 2) |
| Git and the `gh` CLI | any recent | for cloning and opening PRs |

You do not need Docker or Dagger for local work. CI runs the same check inside Dagger.

Traps we actually hit:

- **Corepack's `pnpm` gets in the way.** Node 24 and older come with corepack, which may
  have put a `pnpm` of its own where npm wants to put it. Then npm stops with `EEXIST`. Under
  Node 26.5 that `pnpm` didn't even start (`ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING`). Run
  `corepack disable pnpm`, then install pnpm again.
- **Something else on port 5173 breaks the browser tests.** The Playwright tests
  reuse any server already on port 5173. If it is not this demo (another project's dev
  server, or a `pnpm demo` you left running), both browser tests fail with
  "the server on :5173 is not the privacy-core demo". Check with `lsof -ti tcp:5173`
  and stop it.
- **Biome also checks formatting.** `pnpm gate` fails on a badly formatted file. Run
  `pnpm lint:fix` before you commit.

## 2. Clone, install, run

```bash
git clone https://github.com/gainratio/privacy-core   # 1s
cd privacy-core
npm install -g pnpm@11.5.0                           # 6s
pnpm install                                         # 1s (warm cache; allow a minute cold)
pnpm exec playwright install chromium                # 3s if cached; about a minute the first time
pnpm test                                            # 14s
```

If it worked, `pnpm test` says that every test passed, and then:

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |     100 |      100 |     100 |     100 |
```

To see the library working in a browser:

```bash
pnpm demo    # then open http://localhost:5173, click "Approve & send"
```

Stop it with Ctrl-C when you are done (see the port trap above).

## 3. The full check

```bash
pnpm gate    # about 30s
```

This is exactly what CI runs (`.github/workflows/dagger.yml` calls the Dagger `ci`
function, which first checks the exact commit with a shared guard, then runs
`pnpm gate` in a Node 24 container). What `pnpm gate` runs, in order: Biome lint and
format check, TypeScript type checks (library and demo), Vitest unit tests with
coverage that must stay at 100% for lines, branches, functions and statements,
Playwright tests in real Chromium, then the build. If it passes locally, it should
pass in CI.

## 4. Map of the code

| Path | What it is |
| --- | --- |
| `src/index.ts` | The public API. Everything a user can import. Must stay browser-safe (no `node:` imports). |
| `src/detect/kinds/` | The detection rules, one file for each kind of value: `card.ts`, `email.ts`, `phone.ts` and so on. |
| `src/detect/patterns.ts` | The list that puts the rules together, plus the small merchant and name lists. |
| `src/detect/checksums.ts` | Number checks: Luhn for cards, mod-97 for IBANs, SSA rules for bare SSNs. |
| `src/detect/detector.ts` | `detect()`: runs the rules and merges overlapping matches. |
| `src/redact.ts`, `src/vault.ts`, `src/rehydrate.ts` | Swap values for labels, hold the real values in memory, put them back. |
| `src/egress.ts` | `approve()`, `guardedProvider()` and the typed payload that providers require. |
| `src/egressReceipt.ts` | Optional signed receipts, and `DETECTOR_VERSION`. |
| `src/providers/` | `NoLLMProvider` (offline stand-in), `OpenRouterProvider`, `makeProvider`. |
| `test/` | Vitest unit tests. `detector-completeness.test.ts` sends twelve common formats and checks what reaches the network. `readme.contract.test.ts` runs the examples in the README and in [DETECTION.md](DETECTION.md). |
| `e2e/` | Playwright tests that drive the demo and fail if a real value appears in the outgoing request. |
| `examples/try.mjs`, `examples/chat.mjs` | The examples in the README and in [QUICKSTART.md](QUICKSTART.md). A test runs them and compares the output with the page. |
| `examples/demo/` | The Vite browser demo. It uses only the public API. |

More on how these fit together: [Architecture](ARCHITECTURE.md).

## 5. Make your first change

A typical small change: teach the detector one more merchant name, say `Target`.
Test first.

1. Add a failing test. Create `test/first-change.test.ts`:

   ```ts
   import { describe, expect, it } from "vitest";
   import { detect } from "../src/index.js";

   describe("merchant dictionary", () => {
     it("finds Target as a merchant", () => {
       const spans = detect("Paid $5.00 at Target on 01/02/2026.");
       expect(
         spans.filter((s) => s.type === "MERCHANT").map((s) => s.value),
       ).toContain("Target");
     });
   });
   ```

2. Run just that test and watch it fail:

   ```bash
   pnpm exec vitest run test/first-change.test.ts   # about 1s, 1 failed
   ```

3. Add `"Target",` to the `MERCHANTS` list in `src/detect/patterns.ts`. Run the test
   again; it passes.

4. Run `pnpm gate`. It fails in `test/detector-version.test.ts`, on purpose: any change
   to the rules changes which ruleset a signed receipt was made with. Follow the
   comment in that test:
   - bump `DETECTOR_VERSION` in `src/egressReceipt.ts` (for example `"4"` to `"5"`),
   - add the new fingerprint the test printed under a new key in `RULESET_GOLDENS`
     (never edit an old one),
   - update the three assertions in that file that expect the current version.

5. In the table in [DETECTION.md](DETECTION.md), write "From the next version: `Target`"
   after the last shop (a test runs the examples there). Add a line to `CHANGELOG.md`. Run
   `pnpm lint:fix`, then `pnpm gate` again. Now it passes.

Changes that do not touch the rules (a bug fix in `rehydrate`, a provider option)
skip step 4.

## 6. Open a pull request

- Branch from `main` with a short prefix: `fix/…`, `feat/…`, `docs/…`, `ci/…`.
- Bug fixes start with a failing test that shows the bug. New behavior lands with its
  test in the same commit.
- Push and open a PR with `gh pr create`. CI (`dagger.yml`) runs `pnpm gate` against
  your exact commit. It must be green.
- Reviewers look for: tests that fail without your change, 100% coverage kept, nothing
  added to `src/index.ts` that should not be public, no `node:` import in browser code,
  and docs (README, [DETECTION.md](DETECTION.md), [API.md](API.md)) that still match
  what the code does. The rules the project will not bend are in
  [CONTRIBUTING.md](../CONTRIBUTING.md).
