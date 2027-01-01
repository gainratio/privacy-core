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
