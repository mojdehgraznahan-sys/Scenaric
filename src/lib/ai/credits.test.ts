import { describe, expect, it } from "vitest";
import { isCreditsExhaustedApiError } from "./credits";

// Shapes as the SDK's APIError carries them: status, type, message, and the parsed body in `error`.
const apiError = (status: number, body: Record<string, unknown>) => ({
  status,
  type: (body.error as { type?: string } | undefined)?.type ?? null,
  message: `${status} ${JSON.stringify(body)}`,
  error: body,
});

describe("isCreditsExhaustedApiError", () => {
  it("recognises a 402 billing error", () => {
    expect(isCreditsExhaustedApiError(apiError(402, { type: "error", error: { type: "billing_error", message: "Billing problem" } }))).toBe(true);
  });

  it("recognises the monthly spend cap", () => {
    const capped = apiError(429, { type: "error", error: { type: "rate_limit_error", message: "Spend limit", details: { error_code: "enforced_spend_limit_reached" } } });
    expect(isCreditsExhaustedApiError(capped)).toBe(true);
  });

  it("recognises the low credit balance message", () => {
    const low = apiError(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } });
    expect(isCreditsExhaustedApiError(low)).toBe(true);
  });

  it("ignores ordinary rate limits and bad requests", () => {
    expect(isCreditsExhaustedApiError(apiError(429, { type: "error", error: { type: "rate_limit_error", message: "Too many requests" } }))).toBe(false);
    expect(isCreditsExhaustedApiError(apiError(400, { type: "error", error: { type: "invalid_request_error", message: "messages: empty" } }))).toBe(false);
    expect(isCreditsExhaustedApiError(new Error("network down"))).toBe(false);
    expect(isCreditsExhaustedApiError(null)).toBe(false);
  });
});
