// Claude credits running out — shared, client-safe pieces (no "server-only", no SDK runtime
// import), so the server can raise it and the browser can recognise and explain it.
//
// The app uses one Anthropic API key for every workspace, so when its credit runs out every AI
// feature stops at once. runStructured (client.ts) turns the API's error into
// AICreditsExhaustedError and records it in ai_service_status (0063); the AiCreditsBanner
// reads that record, because in production Next.js hides a server action's error message
// from the browser.

export const AI_CREDITS_EXHAUSTED_CODE = "ai_credits_exhausted";

export const AI_CREDITS_EXHAUSTED_TITLE = "Claude credits have run out.";
export const AI_CREDITS_EXHAUSTED_DETAIL =
  "AI-generated content is paused until more credit is added. Ask your workspace owner to top up the Anthropic account, then try again.";
export const AI_CREDITS_EXHAUSTED_MESSAGE = `${AI_CREDITS_EXHAUSTED_TITLE} ${AI_CREDITS_EXHAUSTED_DETAIL}`;

export class AICreditsExhaustedError extends Error {
  readonly code = AI_CREDITS_EXHAUSTED_CODE;
  constructor() {
    super(AI_CREDITS_EXHAUSTED_MESSAGE);
    this.name = "AICreditsExhaustedError";
  }
}

/**
 * True when an Anthropic API error means the account has no usable credit:
 *  - 402 `billing_error` (the API's billing/payment error);
 *  - 429 with `error.details.error_code` "enforced_spend_limit_reached" (the monthly spend cap);
 *  - 400 "Your credit balance is too low…", how the API has reported an empty prepaid balance.
 * Duck-typed on status/type/body so this file stays free of the SDK at runtime.
 */
export function isCreditsExhaustedApiError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: unknown; type?: unknown; message?: unknown; error?: unknown };
  const body = (e.error && typeof e.error === "object" ? (e.error as { error?: unknown }).error ?? e.error : null) as {
    type?: unknown;
    message?: unknown;
    details?: { error_code?: unknown } | null;
  } | null;
  const type = typeof e.type === "string" ? e.type : typeof body?.type === "string" ? body.type : null;
  const message = [e.message, body?.message].filter((m): m is string => typeof m === "string").join(" ");

  if (e.status === 402 || type === "billing_error") return true;
  if (e.status === 429 && body?.details?.error_code === "enforced_spend_limit_reached") return true;
  if (e.status === 400 && /credit balance is too low/i.test(message)) return true;
  return false;
}
