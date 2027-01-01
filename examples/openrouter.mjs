import { guardedProvider, OpenRouterProvider } from "@gainratio/privacy-core";

export const ai = guardedProvider(
  new OpenRouterProvider({
    apiKey: process.env.OPENROUTER_API_KEY,
    model: "openai/gpt-4o-mini",
  }),
);
