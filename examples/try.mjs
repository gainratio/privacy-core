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
