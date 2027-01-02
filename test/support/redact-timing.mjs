// Times a whole redaction of each text OUTSIDE Vitest's coverage instrumentation. The
// perf guard in detection-regressions.test.ts spawns this file as a plain Node child: V8
// block coverage slows tight regex loops several-fold and unevenly, so an absolute
// ceiling measured in-process would either flake under `pnpm test` (coverage on) or be
// too loose to mean anything.
//
// Usage: node --experimental-strip-types redact-timing.mjs <ceilingMs>
// Reads one JSON object from stdin, { "<name>": "<text>", ... }, and prints another one,
// { "<name>": <best-of-3 milliseconds>, ... }. A run already over the ceiling is
// reported as is instead of repeated, so a quadratic regression fails fast with its
// real number.
import { register } from "node:module";
import { json } from "node:stream/consumers";

// Source imports say `./patterns.js` (NodeNext style); the files are `.ts`.
// Resolve a relative `.js` specifier from a `.ts` parent to its `.ts` sibling.
register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, next) {
      if (
        specifier.startsWith(".") &&
        specifier.endsWith(".js") &&
        context.parentURL?.endsWith(".ts")
      ) {
        return next(specifier.slice(0, -3) + ".ts", context);
      }
      return next(specifier, context);
    }
  `)}`,
);

const source = (file) =>
  import(new URL(`../../src/${file}`, import.meta.url).href);
const { redactForEgress } = await source("redact.ts");
const { Vault } = await source("vault.ts");
const { processorClock } = await import("./processor-clock.ts");

const ceiling = Number(process.argv[2]);
const timings = {};
for (const [name, text] of Object.entries(await json(process.stdin))) {
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run++) {
    const elapsed = processorClock();
    await redactForEgress(text, new Vault());
    fastest = Math.min(fastest, elapsed());
    if (fastest >= ceiling) break;
  }
  timings[name] = fastest;
}
process.stdout.write(JSON.stringify(timings));
