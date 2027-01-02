import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as published from "privacy-core-0.3.2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MERCHANTS, NAMES } from "../src/detect/patterns.js";
import * as library from "../src/index.js";
import {
  approve,
  guardedProvider,
  redactForEgress,
  rehydrate,
  UnapprovedPayloadError,
  UnresolvedPlaceholderError,
  unsafeBypass,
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
const api = readFileSync(join(root, "docs/API.md"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  description: string;
  packageManager: string;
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

/**
 * The name and the sentence on every page about this project: here, on npm, on GitHub
 * and on both websites. They are the same letter for letter, so change them everywhere
 * or nowhere.
 */
const NAME = "privacy-core";
const SENTENCE =
  "A TypeScript library that hides card numbers, email addresses and Social Security numbers before text goes to an AI, then puts them back in the answer.";

const SECTION_ORDER = [
  "## Try it",
  "## What it finds",
  "## When to use it",
  "## What it does not do",
  "## Learn more",
];

/** What the README says it finds, and a piece of text that must come out hidden. */
const FINDS = [
  [/card numbers/, "4242 4242 4242 4242"],
  [/email addresses/, "maria@example.com"],
  [/US phone/, "(415) 555-0132"],
  [/Social Security numbers/, "123-45-6789"],
  [/IBANs/, "GB82 WEST 1234 5698 7654 32"],
  [/`Account number:`/, "Account number: 000123456789"],
  [/`Routing number:`/, "Routing number: 021000021"],
  [/amounts\s+like\s+`\$1,482\.10`/, "$1,482.10"],
  [/dates\s+like\s+`01\/14\/2026`/, "01/14/2026"],
] as const;

/** What the library makes of a piece of text before it can be sent. */
const sentAs = async (typed: string): Promise<string> =>
  (await redactForEgress(typed, new Vault())).redactedText;

/** The same for the published 0.3.2, which people who install it have. */
const sentBy032 = async (typed: string): Promise<string> =>
  (await published.redactForEgress(typed, new published.Vault())).redactedText;

/** One label and nothing else, apart from the words in front of it. */
const ALL_HIDDEN = /^[A-Za-z: ]*\[[A-Z]+_1\]$/;

/** What the first screen says that 0.3.2 sends. This code hides all of it. */
const SENT_BY_032 = [
  "Visa4111111111111111",
  "$1500",
  "+14155550132",
  "Account Number: 000123456789",
] as const;

/** What the limits say is missed: one of each kind, in 0.3.2 and in this code. */
const MISSED = [
  "4111, 1111, 1111, 1111",
  "123-45.6789",
  "ada at example dot com",
  "4155550132",
] as const;

const BANNED = [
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

  it("opens with the name and the one sentence, which npm shows too", () => {
    expect(lines[0]).toBe(`# ${NAME}`);
    const first = lines
      .slice(1)
      .find((line) => line.trim() !== "" && !line.startsWith("[!["));
    expect(first).toBe(SENTENCE);
    expect(pkg.description).toBe(SENTENCE);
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

  it("says before anything else that names and street addresses are still sent", async () => {
    const opening = readme.slice(0, at("## Try it"));
    expect(opening).toMatch(
      /Names\s+and\s+street\s+addresses\s+still\s+get\s+sent/,
    );
    const typed = "Maria Lopez, 12 Main Street, Springfield";
    expect(await sentAs(typed)).toBe(typed);
  });

  it.each(SENT_BY_032)(
    "warns before anything else that 0.3.2 sends %s",
    async (typed) => {
      const opening = readme.slice(0, at("## Try it"));
      // With a date, so that it stays true when there is a newer one.
      expect(opening).toMatch(
        /Version\s+0\.3\.2,\s+the\s+newest\s+on\s+npm\s+on\s+1\s+January\s+2027,\s+also\s+sends/,
      );
      expect(opening).toContain(`\`${typed}\``);
      expect(await sentBy032(typed)).toBe(typed);
      expect(await sentAs(typed)).toMatch(ALL_HIDDEN);
    },
  );

  it.each(FINDS)("finds %s, as it says", async (claim, typed) => {
    expect(section("## What it finds")).toMatch(claim);
    const sent = await sentAs(typed);
    expect(sent).toMatch(/\[[A-Z]+_1\]$/);
    expect(sent).not.toMatch(/\d{2}|maria/);
  });

  it("says up to which version these must be written exactly that way", () => {
    expect(section("## What it finds")).toMatch(
      /Up\s+to\s+version\s+0\.3\.2,\s+[^.]*exactly\s+that\s+way/,
    );
  });

  it("says what hiding amounts and dates costs", () => {
    expect(section("## What it finds")).toMatch(/can't\s+total\s+a\s+bill/);
  });

  it("is right about what happens when the AI gets a label wrong", async () => {
    const tryIt = section("## Try it");
    const vault = new Vault();
    await redactForEgress(
      "Maria pays with 4242 4242 4242 4242, Joe with 5555 5555 5555 4444",
      vault,
    );
    const mariasCard = (label: string) => rehydrate(label, vault, vault.ref);
    expect(tryIt).toContain("`[CARD 1]`");
    expect(mariasCard("[CARD 1]")).toBe("[CARD 1]");
    expect(tryIt).toContain("`[CARD_9]`");
    expect(() => mariasCard("[CARD_9]")).toThrow(UnresolvedPlaceholderError);
    for (const page of [tryIt, api]) {
      expect(page.replace(/\s+/g, " ")).toContain(
        "If it mixes up two real labels, the wrong person's number is put back and nothing warns you.",
      );
    }
    expect(mariasCard("[CARD_2]")).toBe("5555 5555 5555 4444");
  });

  it("names the one call that sends text nobody approved", async () => {
    expect(section("## Try it")).toMatch(
      /never\s+approved,\s+unless\s+your\s+code\s+calls\s+`unsafeBypass`/,
    );
    const raw = "4242 4242 4242 4242";
    const ai = guardedProvider({ complete: async (payload) => payload });
    await expect(
      ai.complete({ redactedText: raw, vaultRef: { id: "x" } } as never),
    ).rejects.toThrow(UnapprovedPayloadError);
    const { redactedText } = await ai.complete(
      unsafeBypass(raw, "shows what it does", () => {}),
    );
    expect(redactedText).toBe(raw);
  });

  it("says outright that the example's name is not hidden", () => {
    const tryIt = section("## Try it");
    expect(fenced(tryIt, "text")).toContain("will send:  Maria Lopez asked:");
    expect(tryIt).toMatch(/the name was not/i);
  });

  it("says that asking the person is the app's job, not the library's", () => {
    expect(section("## Try it")).toMatch(/can't tell whether\s+anyone/);
  });

  it("states the honest limits", () => {
    const limits = section("## What it does not do");
    for (const fact of [
      /anonymous. Names stay/,
      /calls the AI\s+directly/,
      /memory/i,
      /512 KiB/,
    ]) {
      expect(limits).toMatch(fact);
    }
  });

  it.each(MISSED)("owns up to sending %s", async (typed) => {
    expect(section("## What it does not do")).toContain(`\`${typed}\``);
    expect(await sentBy032(typed)).toBe(typed);
    expect(await sentAs(typed)).toBe(typed);
  });

  it("owns up to sending the expiry date and the security code", async () => {
    expect(section("## What it does not do")).toMatch(
      /expiry\s+date\s+and\s+security\s+code\s+next\s+to\s+a\s+card\s+are\s+sent/,
    );
    expect(await sentAs("Visa 4242 4242 4242 4242, 12/27, CVV 123")).toBe(
      "Visa [CARD_1], 12/27, CVV 123",
    );
  });

  it("owns up to the few names and shops that are built in for the demo", () => {
    expect(section("## What it finds")).toMatch(
      /a\s+few\s+names\s+and\s+shops\s+built\s+in/,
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

describe.each([
  ["README.md", "examples/try.mjs"],
  ["docs/QUICKSTART.md", "examples/chat.mjs"],
])("the example in %s is real", (page, file) => {
  const shown = readFileSync(join(root, page), "utf8");
  const example = join(root, file);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(`quotes ${file} exactly`, () => {
    expect(fenced(shown, "js")).toBe(readFileSync(example, "utf8"));
  });

  it(`pastes exactly what ${file} prints`, async () => {
    const printed: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      printed.push(args.join(" "));
    });
    await import(/* @vite-ignore */ pathToFileURL(example).href);
    expect(fenced(shown, "text")).toBe(`${printed.join("\n")}\n`);
  });
});

/** Node 25 and newer come without corepack, so `corepack enable` is no way to get pnpm. */
describe.each(["docs/QUICKSTART.md", "docs/GETTING_STARTED.md", "docs/CI.md"])(
  "%s",
  (path) => {
    it("installs the pnpm version that package.json names, without corepack", () => {
      const page = readFileSync(join(root, path), "utf8");
      expect(page).toContain(`npm install -g ${pkg.packageManager}`);
      expect(page).not.toContain("corepack enable");
    });
  },
);

describe("docs/DETECTION.md", () => {
  const page = readFileSync(join(root, "docs/DETECTION.md"), "utf8");
  /** What the page puts in front of everything 0.3.2 doesn't do. */
  const NEXT_VERSION = "From the next version:";

  /** The examples in one column of the table, each in backticks, split by version. */
  const column = (index: number): { now: string[]; next: string[] } => {
    const examples = (cells: readonly string[]) =>
      cells.flatMap((cell) =>
        [...cell.matchAll(/`([^`]+)`/g)].map(([, example]) => example ?? ""),
      );
    const cells = page
      .split("\n")
      .filter((line) => line.startsWith("| ") && line.includes("`"))
      .map((row) => (row.split("|")[index] ?? "").split(NEXT_VERSION));
    return {
      now: examples(cells.map(([now]) => now ?? "")),
      next: examples(cells.map(([, next]) => next ?? "")),
    };
  };
  const hidden = column(2);
  const sent = column(3);

  /** The pairs written as "`this` goes out as `that`", or with other words in between. */
  const pairs = (words: string) =>
    [
      ...page.matchAll(
        new RegExp(`\`([^\`]+)\`\\s+${words}\\s+\`([^\`]+)\``, "g"),
      ),
    ].map(([, typed, result]) => [typed ?? "", result ?? ""] as const);
  const goesOutAs = pairs("goes\\s+out\\s+as");
  const became = pairs("became");

  it("has examples to check", () => {
    expect(hidden.now.length).toBeGreaterThan(20);
    expect(hidden.next.length).toBeGreaterThan(30);
    expect(sent.now.length).toBeGreaterThan(20);
    expect(sent.next).toEqual([]);
    expect(goesOutAs.length).toBeGreaterThan(5);
    expect(became.length).toBeGreaterThan(2);
  });

  it("covers everything the README's first screen warns about", () => {
    expect(hidden.next).toEqual(expect.arrayContaining([...SENT_BY_032]));
  });

  it.each(hidden.now)("%s is hidden, by 0.3.2 too", async (typed) => {
    expect(await sentBy032(typed)).toMatch(ALL_HIDDEN);
    expect(await sentAs(typed)).toMatch(ALL_HIDDEN);
  });

  it.each(hidden.next)("%s is hidden from the next version", async (typed) => {
    expect(await sentBy032(typed)).not.toMatch(ALL_HIDDEN);
    expect(await sentAs(typed)).toMatch(ALL_HIDDEN);
  });

  it.each(sent.now)("%s is sent as it is, by 0.3.2 too", async (typed) => {
    expect(await sentBy032(typed)).toBe(typed);
    expect(await sentAs(typed)).toBe(typed);
  });

  it.each(goesOutAs)("%s goes out as %s", async (typed, result) => {
    expect(await sentAs(typed)).toBe(result);
  });

  it.each(became)(
    "%s became %s in 0.3.2 and is whole now",
    async (typed, result) => {
      expect(await sentBy032(typed)).toBe(result);
      expect(await sentAs(typed)).toMatch(ALL_HIDDEN);
    },
  );
});

describe("docs/API.md", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says which published version its examples were run against", () => {
    expect(api).toContain(`version ${pkg.version}`);
  });

  it("lists every error, and marks the one that 0.3.2 doesn't have", () => {
    const errors = Object.keys(library).filter((name) => /Error$/.test(name));
    for (const name of errors) expect(api).toContain(`\`${name}\``);
    const unpublished = errors.filter((name) => !(name in published));
    expect(unpublished).toEqual(["MissingBypassReasonError"]);
    expect(api).toMatch(
      /From\s+the\s+next\s+version:\s+`MissingBypassReasonError`/,
    );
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
