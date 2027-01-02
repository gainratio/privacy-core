import {
  assertApproved,
  type LlmProvider,
  type RedactedPayload,
} from "../egress.js";
import type { RedactedResponse } from "../types.js";

/** "Nothing private" would be false: the text may well have a name or an address in it. */
const NOTHING =
  "none. Names and street addresses aren't hidden, so check the text yourself";

/**
 * Stands in for the AI when there is no API key, so that the demo runs at once. It sends
 * nothing. It answers with the labels it got, and only those, because `rehydrate` refuses
 * a label the vault never made.
 */
export class NoLLMProvider implements LlmProvider {
  async complete(payload: RedactedPayload): Promise<RedactedResponse> {
    // Like every other provider, it takes approved text only.
    assertApproved(payload);
    const labels = new Set(payload.redactedText.match(/\[[A-Z]+_\d+\]/g));
    const hidden = labels.size > 0 ? [...labels].join(", ") : NOTHING;
    return {
      redactedText: `This is a stand-in, not a real AI.\nHidden in your text: ${hidden}.`,
    };
  }
}
