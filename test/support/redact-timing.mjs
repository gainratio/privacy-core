// Times a whole redaction on repeated hostile units OUTSIDE Vitest's coverage
// instrumentation. The perf guard in detection-regressions.test.ts spawns this
// file as a plain Node child: V8 block coverage slows tight regex loops
// several-fold and unevenly, so an absolute ceiling measured in-process would
// either flake under `pnpm test` (coverage on) or be too loose to mean anything.
//
// Usage: node --experimental-strip-types redact-timing.mjs <size> <JSON units> <ceilingMs>
// A `#` in a unit becomes a running number, so that every value is a different one.
// Prints one JSON object: { "<unit>": <best-of-3 milliseconds>, ... }. A run
// already over the ceiling is reported as is instead of repeated, so a
// quadratic regression fails fast with its real number.
import { register } from "node:module";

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

/** The unit again and again, up to `size` characters. */
function repeated(unit, size) {
  let text = "";
  for (let i = 1; text.length < size; i++) text += unit.replace("#", i);
  return text.slice(0, size);
}

const size = Number(process.argv[2]);
const units = JSON.parse(process.argv[3]);
const ceiling = Number(process.argv[4]);
const timings = {};
for (const unit of units) {
  const input = repeated(unit, size);
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run++) {
    const started = performance.now();
    await redactForEgress(input, new Vault());
    fastest = Math.min(fastest, performance.now() - started);
    if (fastest >= ceiling) break;
  }
  timings[unit] = fastest;
}
process.stdout.write(JSON.stringify(timings));
