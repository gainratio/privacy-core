import type { EntityType } from "../types.js";

/** A regex recognizer, optionally gated by a checksum/structure accept-test. */
export interface Rule {
  readonly type: EntityType;
  readonly re: RegExp;
  readonly accept?: (match: string) => boolean;
  /**
   * `"every-start"`: after each match, the next attempt begins ONE character
   * in, so a real value hidden inside a longer, rejected candidate that began
   * too early is still found. Default: resume after the (accepted) match.
   */
  readonly scan?: "every-start";
  /**
   * For a gated rule: how long the longest valid value is that a rejected match begins
   * with, if there is one (a valid value followed by more text).
   */
  readonly shorter?: (match: string) => number | undefined;
}
