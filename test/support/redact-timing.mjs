// Times a whole redaction on repeated hostile units OUTSIDE Vitest's coverage
// instrumentation. The perf guard in detection-regressions.test.ts spawns this
// file as a plain Node child: V8 block coverage slows tight regex loops
// several-fold and unevenly, so an absolute ceiling measured in-process would
// either flake under `pnpm test` (coverage on) or be too loose to mean anything.
//
// Usage: node --experimental-strip-types redact-timing.mjs <size> <JSON units> <ceilingMs>
// A `#` in a unit becomes a running number, and a `\u0660` one in Arabic digits, so that
// every value is a different one. The size is in bytes of UTF-8, like the input limit.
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

const inArabicDigits = (number) =>
  String(number).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));

/** The unit again and again, up to `size` bytes. */
function repeated(unit, size) {
  let text = "";
  let bytes = 0;
  for (let i = 1; ; i++) {
    const next = unit.replace("#", i).replace("\u0660", inArabicDigits(i));
    bytes += Buffer.byteLength(next);
    if (bytes > size) return text;
    text += next;
  }
}

/** Processor time so far. Waiting while other programs run does not count. */
function cpuMilliseconds() {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
}

const size = Number(process.argv[2]);
const units = JSON.parse(process.argv[3]);
const ceiling = Number(process.argv[4]);
const timings = {};
for (const unit of units) {
  const input = repeated(unit, size);
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run++) {
    const started = cpuMilliseconds();
    await redactForEgress(input, new Vault());
    fastest = Math.min(fastest, cpuMilliseconds() - started);
    if (fastest >= ceiling) break;
  }
  timings[unit] = fastest;
}
process.stdout.write(JSON.stringify(timings));
