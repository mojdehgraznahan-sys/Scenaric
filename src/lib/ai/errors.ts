// Client-safe: no "server-only" import, unlike ./client.ts. Split out so components
// (e.g. ask-ai.tsx) can catch/check this error without pulling server-only code into
// the client bundle. The SDK import below is type-only, so it's erased at compile time
// and doesn't pull the real SDK into the client bundle either.
import type { APIError } from "@anthropic-ai/sdk";

export { AICreditsExhaustedError, AI_CREDITS_EXHAUSTED_CODE, AI_CREDITS_EXHAUSTED_MESSAGE, isCreditsExhaustedApiError } from "./credits";

export class AIGenerationFailedError extends Error {
  constructor(
    public readonly step: string,
    public readonly reason: "refusal" | "schema_validation_failed",
    public readonly attempts: number
  ) {
    super(`AI generation failed for step "${step}" after ${attempts} attempt(s): ${reason}`);
    this.name = "AIGenerationFailedError";
  }
}

// Distinguishes "couldn't load the scenario/project to generate from" (bad id, RLS, DB
// error) from AIGenerationFailedError above ("loaded fine, the model call itself failed") —
// callers (e.g. a storyline-generation route) can give a different user-facing message for
// each via instanceof.
export class StorylineScenarioNotFoundError extends Error {
  constructor(
    public readonly scenarioId: string,
    public readonly cause: unknown
  ) {
    super(`Scenario ${scenarioId} (or its project) could not be loaded.`);
    this.name = "StorylineScenarioNotFoundError";
  }
}

// A plain "no such row" lookup failure that isn't scenario-shaped (unlike
// StorylineScenarioNotFoundError above) — e.g. a strategic option id that doesn't exist or
// doesn't belong to the given project. Kept generic rather than named after one caller since
// several plain-CRUD routes (not just AI-generation ones) need a real 404 instead of
// errorResponse's unknown-error 500 fallback.
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

// An app-authored input-validation failure (e.g. "focal question can't be emptied without a
// refined replacement", or a strict-mode readiness check) — safe to surface verbatim, unlike
// a raw SDK/DB error message, since the message is always written by this codebase, never by
// a third party. Maps to a real 400 in errorResponse/describeError, distinct from
// NotFoundError's 404.
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

// The caller is signed in but their org role doesn't allow this (e.g. a viewer writing, or a
// non-owner managing members). App-authored message, safe to show verbatim; maps to a 403.
export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

// Postgres insufficient_privilege (42501) — what a row-level-security write policy raises,
// which since 0057 most often means a viewer tried to change something.
export const VIEW_ONLY_MESSAGE = "You have view-only access to this workspace. Ask an owner to change your role.";
export function isRlsViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "42501";
}

// A programmer/policy error, not a runtime user-input problem: some ai-*.ts action tried to
// attach webSearch on a step outside RESEARCH_MODE_ALLOWED_STEPS (../ai/client.ts) — caught
// before the Anthropic call is even made. See SCHWARTZ_METHODOLOGY_SKILL.md's "Where research
// mode is allowed vs. forbidden" section for the policy this enforces.
export class ResearchModeNotAllowedError extends Error {
  constructor(public readonly step: string) {
    super(
      `Research mode (web_search) is not permitted for step "${step}" — see SCHWARTZ_METHODOLOGY_SKILL.md's ` +
        `"Where research mode is allowed vs. forbidden" section for the allowed steps.`
    );
    this.name = "ResearchModeNotAllowedError";
  }
}

// Thrown by a web-search-enabled call when the failure happened at the API/transport level
// (rate limit, auth, the org's plan lacking web search access, etc.) rather than the model
// producing a bad response — distinct from AIGenerationFailedError (schema/refusal). Wraps
// the real Anthropic.APIError as `cause` so a caller needing more granularity (e.g.
// cause.status === 429 for "rate limited") still can, without this class guessing at every
// individual status code itself.
export class AIWebSearchError extends Error {
  constructor(public readonly cause: APIError) {
    super(`Web-search-enabled AI call failed: ${cause.message}`);
    this.name = "AIWebSearchError";
  }
}
