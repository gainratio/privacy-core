import {
  approve,
  detect,
  type EgressGovernance,
  guardedProvider,
  type LlmProvider,
  makeProvider,
  type RedactedPayload,
  redactForEgress,
  rehydrate,
  type Span,
  UnapprovedPayloadError,
  Vault,
} from "@gainratio/privacy-core";
import { SYNTHETIC_STATEMENT } from "@gainratio/privacy-core/testing";
import "./styles.css";

interface Refs {
  readonly input: HTMLTextAreaElement;
  readonly setList: HTMLElement;
  readonly wire: HTMLElement;
  readonly answer: HTMLElement;
  readonly status: HTMLElement;
  readonly send: HTMLButtonElement;
  readonly receiptsToggle: HTMLInputElement;
  readonly receipts: HTMLElement;
  readonly tryUnapproved: HTMLButtonElement;
}

// The browser NEVER holds the OpenRouter key. When VITE_USE_OPENROUTER=1, the
// app talks to the same-origin dev proxy (see vite.config.ts), which injects the
// server-side key. The `apiKey` below is only a non-secret sentinel that selects
// the OpenRouter code path; the endpoint points at the local proxy.
const useOpenRouter = import.meta.env.VITE_USE_OPENROUTER === "1";
const { provider, label } = makeProvider({
  apiKey: useOpenRouter ? "via-dev-proxy" : undefined,
  model: import.meta.env.VITE_OPENROUTER_MODEL,
  endpoint: useOpenRouter ? "/openrouter/api/v1/chat/completions" : undefined,
  // No key means run the stand-in — opt in explicitly so a genuinely
  // missing production key fails closed instead of silently downgrading.
  allowOffline: !useOpenRouter,
});

// A FIXED, documented NON-SECRET seed, used only to sign DEMO receipts in the
// browser so the receipts pane is reproducible. A real deployment keeps its
// signing seed server-side and never ships it to the client.
const DEMO_SEED =
  "0101010101010101010101010101010101010101010101010101010101010101";

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );
}

/** A structural view of the fields a signed receipt exposes for display. */
interface DisplayReceipt {
  readonly payload: {
    readonly decision: string;
    readonly provider: string;
    readonly args_digest: string;
  };
  readonly signature: string;
  readonly public_key: string;
}

/** Append one sealed decision receipt to the receipts pane. */
function appendReceipt(refs: Refs, receipt: DisplayReceipt): void {
  const { decision, provider: prov, args_digest } = receipt.payload;
  const li = document.createElement("li");
  li.className = `receipt receipt-${decision}`;
  li.innerHTML =
    `<code>${escapeHtml(decision.toUpperCase())}</code> ` +
    `<span class="raw">${escapeHtml(prov)}</span> ` +
    `<em>fingerprint ${escapeHtml(args_digest.slice(0, 22))}… · signed ✓</em>`;
  refs.receipts.appendChild(li);
}

/** Governance that seals every allow/deny at the guard into a signed receipt. */
function governance(refs: Refs): EgressGovernance {
  return {
    provider: label,
    seedHex: DEMO_SEED,
    onReceipt: (r) => appendReceipt(refs, r),
  };
}

/** The plain provider, or the governed (receipt-sealing) wrapper when toggled on. */
function activeProvider(refs: Refs): LlmProvider {
  return refs.receiptsToggle.checked
    ? guardedProvider(provider, governance(refs))
    : provider;
}

/** Render what was hidden: each token, its raw value (escaped), and its type. */
function renderSet(refs: Refs, spans: readonly Span[], vault: Vault): void {
  const seen = new Set<string>();
  const rows: string[] = [];
  for (const s of spans) {
    const token = vault.tokenize(s.type, s.value); // stable; reuses existing token
    if (seen.has(token)) continue;
    seen.add(token);
    rows.push(
      `<li><code>${escapeHtml(token)}</code> ← <span class="raw">${escapeHtml(s.value)}</span> <em>${s.type}</em></li>`,
    );
  }
  refs.setList.innerHTML = rows.join("") || "<li>Nothing was hidden.</li>";
}

function showError(refs: Refs, err: unknown): void {
  refs.answer.textContent = String(err);
  refs.status.textContent = "Something went wrong. Step 3 shows the error.";
}

/** Live preview: show what is hidden + the exact text to be sent BEFORE approval. */
async function refreshPreview(refs: Refs): Promise<void> {
  try {
    const vault = new Vault();
    const spans = detect(refs.input.value);
    const pending = await redactForEgress(refs.input.value, vault);
    refs.wire.textContent = pending.redactedText;
    renderSet(refs, spans, vault);
  } catch (err) {
    // Fail closed, visibly: e.g. input already contains placeholder-shaped
    // text ([CARD_1]), which would make restore ambiguous.
    refs.wire.textContent = `Refused: ${String(err)}`;
    refs.setList.replaceChildren();
  }
}

/** redact → review → APPROVE (the click) → send → rehydrate, fresh vault per run. */
async function runLoop(refs: Refs): Promise<void> {
  refs.send.disabled = true;
  refs.receipts.replaceChildren();
  refs.status.textContent = "Hiding private values on this device…";
  const vault = new Vault();
  try {
    const spans = detect(refs.input.value);
    const pending = await redactForEgress(refs.input.value, vault);
    refs.wire.textContent = pending.redactedText;
    renderSet(refs, spans, vault);
    // The click on "Approve & send" IS the explicit review action: the user
    // has seen what is hidden + the exact text above. Nothing is
    // sendable until this line runs — zero detections included.
    const payload = approve(pending, () => {});
    refs.status.textContent = "Approved. Sending…";
    const res = await activeProvider(refs).complete(payload);
    // Bind the restore to the vault the payload was redacted with.
    refs.answer.textContent = rehydrate(
      res.redactedText,
      vault,
      payload.vaultRef,
    );
    refs.status.textContent =
      "Done. Of your text, the AI got only what step 2 showed. " +
      "Hidden values in the answer were put back on this device.";
  } catch (err) {
    showError(refs, err);
  } finally {
    refs.send.disabled = false;
  }
}

/**
 * Demonstrate the runtime egress guard: attempt to send a payload that was NEVER
 * approved (a forged capability, as a buggy or hostile caller would build). Every
 * provider calls assertApproved first, so the send is refused fail-closed and
 * nothing leaves the device — and with receipts on, the refusal is itself sealed
 * as a signed DENY receipt.
 */
async function tryUnapproved(refs: Refs): Promise<void> {
  refs.receipts.replaceChildren();
  refs.answer.textContent = "";
  const forged = {
    redactedText: "Pay [NAME_1] now — never reviewed.",
    vaultRef: { id: "forged-never-approved" },
    approvedAt: Date.now(),
  } as unknown as RedactedPayload;
  try {
    await activeProvider(refs).complete(forged);
    showError(refs, "Text that nobody approved was sent. This is a bug.");
  } catch (err) {
    if (!(err instanceof UnapprovedPayloadError)) return showError(refs, err);
    refs.status.textContent =
      "Refused, because nobody approved this text. Nothing was sent.";
  }
}

function queryRef<T extends HTMLElement>(root: HTMLElement, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing element: ${sel}`);
  return el;
}

function buildRefs(root: HTMLElement): Refs {
  return {
    input: queryRef<HTMLTextAreaElement>(root, "#input"),
    setList: queryRef(root, "#set"),
    wire: queryRef(root, "#wire"),
    answer: queryRef(root, "#answer"),
    status: queryRef(root, "#status"),
    send: queryRef<HTMLButtonElement>(root, "#send"),
    receiptsToggle: queryRef<HTMLInputElement>(root, "#receipts-toggle"),
    receipts: queryRef(root, "#receipts"),
    tryUnapproved: queryRef<HTMLButtonElement>(root, "#try-unapproved"),
  };
}

export function mountApp(root: HTMLElement): void {
  root.innerHTML = TEMPLATE.replace("{{ai}}", escapeHtml(label));
  const refs = buildRefs(root);
  refs.input.value = SYNTHETIC_STATEMENT;
  refs.input.addEventListener("input", () => void refreshPreview(refs));
  refs.send.addEventListener("click", () => void runLoop(refs));
  refs.tryUnapproved.addEventListener("click", () => void tryUnapproved(refs));
  void refreshPreview(refs);
}

const TEMPLATE = `
  <header>
    <h1>privacy-core</h1>
    <p>Hides card numbers, email addresses and Social Security numbers before text goes to an AI,
       then puts them back in the answer. It misses some things, and most names and street
       addresses are sent as they are, so read step 2 before you approve it.
       The AI here: <strong>{{ai}}</strong></p>
  </header>
  <main>
    <section>
      <h2>1 · Paste private text</h2>
      <textarea id="input" spellcheck="false"></textarea>
    </section>
    <section>
      <h2>2 · Check what will be sent</h2>
      <p class="hint">What is hidden:</p>
      <ul id="set" class="set"></ul>
      <p class="hint">The exact text the AI gets:</p>
      <pre id="wire" class="wire"></pre>
      <label class="toggle">
        <input type="checkbox" id="receipts-toggle" />
        Keep a signed record of what is sent or refused
      </label>
      <div class="actions">
        <button id="send">Approve &amp; send →</button>
        <button id="try-unapproved" class="danger">Try to send without approval (see it refused)</button>
      </div>
      <p id="status" class="status"></p>
    </section>
    <section>
      <h2>Signed records</h2>
      <p class="hint">Tick the box in step 2. Then send the text (<code>allow</code>), or try to
         send without approval (<code>deny</code>). If someone changes a record later, it shows.</p>
      <ul id="receipts" class="set"></ul>
    </section>
    <section>
      <h2>3 · The answer, with the real values put back</h2>
      <pre id="answer" class="answer"></pre>
    </section>
  </main>
`;
