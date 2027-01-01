import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MERCHANTS, NAMES } from "../src/detect/patterns.js";
import {
  approve,
  redactForEgress,
  rehydrate,
  UnapprovedPayloadError,
  Vault,
} from "../src/index.js";

/**
 * The README contract. The README is for someone who has never heard of this
 * package and gives it a minute, so this pins its shape (title, one-sentence
 * description, sections in order, a word limit), runs the pasted examples, and
 * checks the facts it promises: the name that is NOT caught, the limits, the
 * links, and a banned-jargon list. It does not judge the prose.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readme = readFileSync(join(root, "README.md"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  description: string;
  version: string;
};

const at = (heading: string): number => {
  const index = readme.indexOf(`\n${heading}\n`);
  expect(index, heading).toBeGreaterThan(-1);
  return index;
};

const section = (heading: string): string => {
  const start = at(heading) + heading.length + 2;
  const next = readme.indexOf("\n## ", start);
  return readme.slice(start, next === -1 ? undefined : next);
};

/** What a person reads: no fenced code, badges, pictures, or URLs. */
const text = readme
  .replace(/```[\s\S]*?```/g, "")
  .replace(/^\[!\[.*$/gm, "")
  .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
  .replace(/\]\([^)]*\)/g, "]");

/** The same text without inline code, for the jargon check. */
const prose = text.replace(/`[^`\n]*`/g, "");

/** Words a reader has to read, code not counted. The rest belongs in docs/. */
const MAX_PROSE_WORDS = 600;

/** The contents of the first ```lang block in a section. */
const fenced = (body: string, lang: string): string => {
  const found = body.match(new RegExp(`\`\`\`${lang}\\n([\\s\\S]*?)\`\`\``));
  expect(found, `a ${lang} block`).not.toBeNull();
  return found?.[1] ?? "";
};

const SECTION_ORDER = [
  "## Try it",
  "## When to use it",
  "## What it does not do",
  "## Learn more",
];

const BANNED = [
  /\bnorthstar\b/i,
  /\bseam\b/i,
  /\blego\b/i,
  /trust envelope/i,
  /fail[- ]closed/i,
  /\bgate\b/i,
  /\bfleet\b/i,
  /\bportfolio\b/i,
  /production[- ]ready/i,
  /\brobust\b/i,
  /\bblazing\b/i,
  /enterprise[- ]grade/i,
  /\bseamless/i,
  /\begress\b/i,
  /\brehydrat/i,
  /At a glance/,
  /Try it in 60 seconds/,
];

describe("README contract", () => {
  const lines = readme.split("\n");

  it("opens with the package name, then one plain sentence equal to the package description", () => {
    expect(lines[0]).toBe("# @gainratio/privacy-core");
    const tagline = lines
      .slice(1)
      .find((line) => line.trim() !== "" && !line.startsWith("[!["));
    expect(tagline).toBe(pkg.description);
    expect(pkg.description.length).toBeLessThanOrEqual(120);
    expect(pkg.description).toMatch(/card numbers/);
    expect(pkg.description).toMatch(/AI/);
    // Passport and licence numbers are "ID numbers" too, and nothing finds them.
    expect(pkg.description).not.toMatch(/ID numbers|\bnames?\b|\ball\b/i);
  });

  it("is short enough to read in a couple of minutes", () => {
    const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    expect(words.length).toBeLessThanOrEqual(MAX_PROSE_WORDS);
  });

  it("keeps at most three badges (CI, version, license)", () => {
    expect(readme.split("[![").length - 1).toBeLessThanOrEqual(3);
  });

  it("has the standard sections, in order", () => {
    const positions = SECTION_ORDER.map(at);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("says outright that the example's name is not hidden", () => {
    const tryIt = section("## Try it");
    expect(fenced(tryIt, "text")).toContain("will send:  Maria Lopez asked:");
    expect(tryIt).toMatch(/the name was not/i);
  });

  it("says that asking the person is the app's job, not the library's", () => {
    expect(section("## Try it")).toMatch(/can't tell\s+whether anyone/);
  });

  it("states the honest limits", () => {
    const limits = section("## What it does not do");
    for (const fact of [
      /names/i,
      /can't\s+add up amounts/,
      /calls the AI\s+directly/,
      /anonymous/i,
      /memory/i,
      /512 KiB/,
    ]) {
      expect(limits).toMatch(fact);
    }
  });

  it("owns up to the few names and shops that are built in for the demo", () => {
    expect(section("## What it does not do")).toMatch(
      /A few names and\s+shops are built in/,
    );
    // "A few" has to stay true. A real name list needs new words in the README.
    expect(NAMES.length).toBeLessThanOrEqual(10);
    expect(MERCHANTS.length).toBeLessThanOrEqual(10);
  });

  it("links every doc under Learn more", () => {
    const more = section("## Learn more");
    for (const doc of [
      "docs/API.md",
      "docs/DETECTION.md",
      "docs/ARCHITECTURE.md",
      "docs/QUICKSTART.md",
      "docs/GETTING_STARTED.md",
      "SECURITY.md",
      "CHANGELOG.md",
      "LICENSE",
    ]) {
      expect(more, doc).toContain(`](${doc})`);
    }
  });

  it("uses no internal jargon or hype in its prose", () => {
    for (const word of BANNED) {
      expect(prose, String(word)).not.toMatch(word);
    }
  });

  it("resolves every relative link to a file in the repo", () => {
    const targets = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map(
      (match) => match[1] ?? "",
    );
    const relative = targets.filter(
      (target) => !/^(?:[a-z]+:|#)/i.test(target),
    );
    expect(relative.length).toBeGreaterThan(0);
    for (const target of relative) {
      const path = target.split("#")[0] ?? "";
      expect(existsSync(join(root, path)), target).toBe(true);
    }
  });
});

describe("the README example is real", () => {
  const tryIt = section("## Try it");
  const example = join(root, "examples/try.mjs");

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("quotes examples/try.mjs exactly", () => {
    expect(fenced(tryIt, "js")).toBe(readFileSync(example, "utf8"));
  });

  it("pastes exactly what examples/try.mjs prints", async () => {
    const printed: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      printed.push(args.join(" "));
    });
    await import(/* @vite-ignore */ pathToFileURL(example).href);
    expect(fenced(tryIt, "text")).toBe(`${printed.join("\n")}\n`);
  });
});

describe("docs/API.md", () => {
  const api = readFileSync(join(root, "docs/API.md"), "utf8");

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says which published version its examples were run against", () => {
    expect(api).toContain(`version ${pkg.version}`);
  });

  const ANSWER = "I refunded [CARD_1].";
  it.each([
    ["examples/your-ai.mjs", { answer: ANSWER }],
    [
      "examples/openrouter.mjs",
      { choices: [{ message: { content: ANSWER } }] },
    ],
  ])(
    "quotes %s, which sends labels and nothing unapproved",
    async (file, reply) => {
      expect(api).toContain(readFileSync(join(root, file), "utf8"));
      const sent: string[] = [];
      vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
        sent.push(String(init.body));
        return Response.json(reply);
      });
      const { ai } = await import(
        /* @vite-ignore */ pathToFileURL(join(root, file)).href
      );

      const vault = new Vault();
      const pending = await redactForEgress(
        "Refund 4242 4242 4242 4242",
        vault,
      );
      const payload = approve(pending, () => {});
      const { redactedText } = await ai.complete(payload);
      expect(rehydrate(redactedText, vault, payload.vaultRef)).toBe(
        "I refunded 4242 4242 4242 4242.",
      );

      const unapproved = { redactedText: "Refund 4242 4242 4242 4242" };
      await expect(ai.complete(unapproved)).rejects.toThrow(
        UnapprovedPayloadError,
      );
      expect(sent).toHaveLength(1);
      expect(sent[0]).toContain("Refund [CARD_1]");
      expect(sent[0]).not.toContain("4242");
    },
  );
});
