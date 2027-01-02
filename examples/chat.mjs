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
