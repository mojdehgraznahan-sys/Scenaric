// Estimated $ cost of AI usage, from logged token counts — client-safe, shared by the Billing tab.
// The Anthropic API returns token counts, never prices, so this is an estimate at published
// per-million-token rates, not an invoice.
//
// Every runStructured() call uses one model (client.ts's MODEL, claude-sonnet-5). Cache writes
// and reads are priced at the standard ephemeral-cache multipliers (1.25x / 0.1x of input).
// Update this table if MODEL changes.
export const AI_MODEL_LABEL = "Claude Sonnet 5";

const RATE_PER_MTOK = { input: 2.0, output: 10.0, cacheWrite: 2.5, cacheRead: 0.2 };

export interface TokenCounts {
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
}

export function estimateCostUsd(t: TokenCounts): number {
  return (
    (t.inputTokens * RATE_PER_MTOK.input +
      t.outputTokens * RATE_PER_MTOK.output +
      t.cacheCreationInputTokens * RATE_PER_MTOK.cacheWrite +
      t.cacheReadInputTokens * RATE_PER_MTOK.cacheRead) /
    1_000_000
  );
}

/** Every token the model read or wrote, cached reads included. */
export function totalTokens(t: TokenCounts): number {
  return t.inputTokens + t.outputTokens + t.cacheCreationInputTokens + t.cacheReadInputTokens;
}
