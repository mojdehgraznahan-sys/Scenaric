// Is this thing shaped like a driving force at all? — the deterministic half of the Matrix's
// force-qualification gate (design plan Phase 1).
//
// Schwartz's step 4 ranks FORCES. This codebase already draws the line in prose
// (actions/force-writing-rules.ts's FORCE_FRAMING_RULES) and in AI judgment
// (actions/ai-signals-sharpen.ts's force/event/ambiguous verdict): a FORCE is a persistent
// variable that can resolve more than one way over the horizon; an EVENT is a single occurrence,
// evidence FOR a force rather than a force itself.
//
// Some of that line is mechanical and needs no model call: a title carrying a direction verb has
// already picked a side, a title carrying a year names an occasion rather than a variable, and
// poles that are generic or echo the title leave nothing to compare. Those three run free, on
// every force, before any token is spent — and they're the reason this module is plain (no
// "server-only"): force-writing-rules.ts is server-only, so its copy of these rules could never
// be unit tested or reused by a Client Component. The predicates live here now and that file
// delegates to them, so there is exactly one definition.
import { arePolesWeak } from "./poles";

// A title that has already chosen which way the variable goes. "AI adoption accelerates" is a
// forecast; "Pace of enterprise AI adoption" is the variable the forecast is about.
export const DIRECTION_WORDS = ["accelerates", "deepens", "surges", "stalls", "shifts", "dominates", "doubles"];

/** Why a force's wording fails the mechanical test, or null when it passes. */
export type ForceShapeProblem =
  /** The title picks a direction instead of naming what varies. */
  | "direction"
  /** The title names a dated occasion instead of a variable. */
  | "year"
  /** One or both poles are generic, identical, or echo the title (see poles.ts). */
  | "weak_poles";

export function titleNamesDirection(title: string): boolean {
  const lower = title.toLowerCase();
  return DIRECTION_WORDS.some((w) => lower.includes(w));
}

export function titleHasYear(title: string): boolean {
  return /\b(19|20)\d{2}\b/.test(title);
}

/**
 * The first mechanical problem with this force's wording, or null if there is none. Order is
 * deliberate: the title is judged before the poles, because a title that has already picked a
 * side can't be fixed by renaming its ends.
 */
export function forceShapeProblem(title: string, poleA: string, poleB: string): ForceShapeProblem | null {
  if (titleNamesDirection(title)) return "direction";
  if (titleHasYear(title)) return "year";
  if (arePolesWeak(title, [poleA, poleB])) return "weak_poles";
  return null;
}

// What the user is told, per problem. Written for a strategist reading their own force on the
// Matrix — it names the specific fault and what a good title does instead, never a bare "this is
// invalid". `weak_poles` has no entry: MXAssess already shows the inline pole editor for that
// case, and saying it twice on one screen reads as two separate complaints about one problem.
export const FORCE_SHAPE_REASON: Record<Exclude<ForceShapeProblem, "weak_poles">, string> = {
  direction:
    "This already says which way things go, so there is nothing left to be uncertain about. A signal names what varies. The direction is what you bet on afterwards.",
  year: "This names a dated occasion rather than something that varies over your horizon. The date belongs to an event that would move a signal, not to the signal itself.",
};

/* ───────────────────────── the cached verdict ───────────────────────── */
// The client-facing shape of a force_checks row (0055). It lives here, with the mapper, rather
// than in actions/force-checks.ts because that file is "use server" and may only export async
// functions — a plain row mapper can't live there, and both the action layer and the AI layer
// need it.

export interface ForceCheck {
  signalId: string;
  verdict: "force" | "event" | "ambiguous";
  /** 'rules' = decided by forceShapeProblem above, no model call. 'ai' = a judgment. */
  source: "rules" | "ai";
  reason: string;
  /** The reframe to offer, when one could be formed. */
  proposed: { title: string; poleA: string; poleB: string } | null;
  /** Set when this is really evidence for a force the project already has, named verbatim. */
  evidenceFor: string | null;
  /** The wording this verdict was formed against — compare with the force's current wording to
   *  know whether it's stale. Plain strings, so the client can check without hashing. */
  checkedTitle: string;
  checkedPoleA: string;
  checkedPoleB: string;
  dismissed: boolean;
}

export function toForceCheck(row: {
  signal_id: string;
  verdict: "force" | "event" | "ambiguous";
  source: "rules" | "ai";
  reason: string;
  proposed_title: string | null;
  proposed_pole_a: string | null;
  proposed_pole_b: string | null;
  evidence_for: string | null;
  checked_title: string;
  checked_pole_a: string;
  checked_pole_b: string;
  dismissed_at: string | null;
}): ForceCheck {
  return {
    signalId: row.signal_id,
    verdict: row.verdict,
    source: row.source,
    reason: row.reason,
    // All three columns are written together or not at all, so the title alone decides whether
    // there is a proposal to show.
    proposed: row.proposed_title ? { title: row.proposed_title, poleA: row.proposed_pole_a ?? "", poleB: row.proposed_pole_b ?? "" } : null,
    evidenceFor: row.evidence_for,
    checkedTitle: row.checked_title,
    checkedPoleA: row.checked_pole_a,
    checkedPoleB: row.checked_pole_b,
    dismissed: row.dismissed_at !== null,
  };
}

/** True when this verdict was formed against wording the force no longer has. */
export function isForceCheckStale(check: ForceCheck, title: string, poleA: string, poleB: string): boolean {
  return check.checkedTitle !== title || check.checkedPoleA !== poleA || check.checkedPoleB !== poleB;
}
