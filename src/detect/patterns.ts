import { ACCOUNT_RULES } from "./kinds/account.js";
import { AMOUNT_RULES } from "./kinds/amount.js";
import { CARD_RULES } from "./kinds/card.js";
import { DATE_RULES } from "./kinds/date.js";
import { EMAIL_RULES } from "./kinds/email.js";
import { IBAN_RULES } from "./kinds/iban.js";
import { PHONE_RULES } from "./kinds/phone.js";
import { ROUTING_RULES } from "./kinds/routing.js";
import { SSN_RULES } from "./kinds/ssn.js";
import type { Rule } from "./rule.js";

/**
 * The Tier-1 deterministic ruleset (generic + finance packs, v0 scope).
 * Patterns + checksums are ported from Microsoft Presidio's recognizer set;
 * we reuse the durable, well-tested structure, not Presidio's Python runtime.
 *
 * ORDER IS PRIORITY. When two rules produce spans of the same length at the
 * same offset, `mergeOverlaps` keeps the earlier one, so the label-gated
 * ROUTING / ACCOUNT rules are listed BEFORE `SSN`: `Account number: 100200300`
 * stays an ACCOUNT even though those digits are also a structurally valid SSN.
 */
export const RULES: readonly Rule[] = [
  ...EMAIL_RULES,
  ...IBAN_RULES,
  ...CARD_RULES,
  ...DATE_RULES,
  ...ROUTING_RULES,
  ...ACCOUNT_RULES,
  ...SSN_RULES,
  ...PHONE_RULES,
  ...AMOUNT_RULES,
];

/** The finance pack's merchant name set (deterministic dictionary lookup). */
export const MERCHANTS: readonly string[] = [
  "Whole Foods",
  "Starbucks",
  "Amazon",
  "Walmart",
  "Costco",
] as const;

/**
 * A tiny known-names dictionary. Real name coverage is the job of the deferred
 * NER adapter (see Roadmap); this keeps the deterministic spine self-contained
 * and the demo runnable with zero download.
 */
export const NAMES: readonly string[] = [
  "Ada Lovelace",
  "Grace Hopper",
  "Alan Turing",
] as const;
