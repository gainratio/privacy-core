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
