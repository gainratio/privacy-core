import type { Span } from "../../src/index.js";

/** A value that was hidden, and the whole text it was in. */
export interface Hidden {
  readonly value: string;
  readonly text: string;
}

/** What `found` hides in `text` and `others` leave readable, at least in part. */
export function hiddenOnlyBy(
  text: string,
  found: readonly Span[],
  others: readonly Span[],
): Hidden[] {
  const readable = (at: number) =>
    /[\p{L}\p{N}]/u.test(text.charAt(at)) &&
    !others.some((span) => span.start <= at && at < span.end);
  return found
    .filter(({ start, value }) =>
      Array.from(value, (_, i) => start + i).some(readable),
    )
    .map(({ value }) => ({ value, text }));
}
