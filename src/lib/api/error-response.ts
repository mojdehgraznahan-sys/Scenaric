// Shared error → HTTP response mapping for Route Handlers (first used by the Storyline API
// surface, src/app/api/scenarios/[id]/storyline/**). Server Actions don't need this — thrown
// errors there are Next's own problem to serialize — but a Route Handler must turn a thrown
// error into a real Response itself.
import { NextResponse } from "next/server";
import {
  StorylineScenarioNotFoundError,
  AIWebSearchError,
  AIGenerationFailedError,
  NotFoundError,
  ValidationError,
  ResearchModeNotAllowedError,
  ForbiddenError,
  isRlsViolation,
  VIEW_ONLY_MESSAGE,
  AICreditsExhaustedError,
} from "@/lib/ai/errors";

export interface ApiErrorBody {
  error: string;
  /** "ai_credits_exhausted" when Claude credits have run out (src/lib/ai/credits.ts). */
  code?: string;
  // Only present for AIWebSearchError — lets the client tell a rate limit (429) from a
  // permission/auth problem (403/401) without this file guessing at every status code itself.
  cause?: { status: number | undefined; type: string | null };
}

export function errorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof AICreditsExhaustedError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: 402 });
  }
  if (err instanceof StorylineScenarioNotFoundError || err instanceof NotFoundError) {
    return NextResponse.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof ValidationError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof ResearchModeNotAllowedError || err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (isRlsViolation(err)) {
    return NextResponse.json({ error: VIEW_ONLY_MESSAGE }, { status: 403 });
  }
  if (err instanceof AIWebSearchError) {
    return NextResponse.json({ error: err.message, cause: { status: err.cause.status, type: err.cause.type } }, { status: 502 });
  }
  if (err instanceof AIGenerationFailedError) {
    return NextResponse.json({ error: err.message }, { status: 502 });
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json({ error: "Internal server error." }, { status: 500 });
}

// Same mapping, but as a plain string for embedding in a 200 response's per-half result
// (e.g. /generate, where one half failing shouldn't turn the whole response into an error
// status) rather than as the response itself.
export function describeError(err: unknown): string {
  if (err instanceof AICreditsExhaustedError) return err.message;
  if (err instanceof StorylineScenarioNotFoundError || err instanceof NotFoundError) return err.message;
  if (err instanceof ValidationError) return err.message;
  if (err instanceof ResearchModeNotAllowedError || err instanceof ForbiddenError) return err.message;
  if (isRlsViolation(err)) return VIEW_ONLY_MESSAGE;
  if (err instanceof AIWebSearchError) return err.message;
  if (err instanceof AIGenerationFailedError) return err.message;
  if (err instanceof Error) return err.message;
  console.error("[api] unexpected error", err);
  return "Internal server error.";
}
