import { labelled } from "../labelled.js";
import { NINE_DIGITS, OWN_WORD } from "../pieces.js";
import type { Rule } from "../rule.js";

const ROUTING_LABEL = String.raw`routing(?:[\s_-]transit)?|${OWN_WORD}(?:aba|rtn)`;

export const ROUTING_RULES: readonly Rule[] = [
  { type: "ROUTING", re: labelled(ROUTING_LABEL, NINE_DIGITS) },
];
