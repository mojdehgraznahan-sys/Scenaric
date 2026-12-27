// What Monitoring, Home and Strategy may claim about an event or a future, based on the
// evidence actually recorded — so a new project says "not enough information yet" instead of
// showing "Steady" or "On course" by default.
//
// An event's level is CONFIRMED when its latest history row is a real change: a news-scan
// change (always cites a source) or an edit by a named team member. A starting estimate (the
// seed row, often an AI guess) is not. An event is CHECKED when it is confirmed, or a news scan
// has run since it started being tracked (the scan looked and found no change).
import { isSeedEntry, type TrackedEventRow } from "@/lib/decision-tracking";
import type { HealthResult, MomentumResult } from "@/lib/decision-model";

export interface EventEvidence {
  confirmed: boolean;
  checked: boolean;
}

export type ScenarioEvidenceKind =
  | "no_events" // nothing is tracked for this future
  | "unchecked" // events are tracked, but none has been checked against the news yet
  | "too_early" // checked, nothing has moved, and tracking began too recently to call that a trend
  | "ok"; // enough to say something: something moved, or it has held still for long enough

export interface ScenarioEvidence {
  kind: ScenarioEvidenceKind;
  tracked: number;
  checked: number;
  since: string | null; // when the earliest of its events started being tracked
}

// "Steady" means the evidence held still. Saying so after a week or two of tracking would be a
// guess, so a future needs this long before an unchanged score reads as steady.
export const MIN_DAYS_FOR_TREND = 28;

export function eventEvidence(row: Pick<TrackedEventRow, "history" | "trackedSince">, lastScanAt: string | null): EventEvidence {
  const latest = [...row.history].sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
  const confirmed = !!latest && !isSeedEntry(latest);
  const scannedSince = !!(lastScanAt && row.trackedSince && lastScanAt >= row.trackedSince);
  return { confirmed, checked: confirmed || scannedSince };
}

export function scenarioEvidence(
  scenarioId: string,
  rows: Pick<TrackedEventRow, "eventId" | "supports" | "trackedSince">[],
  evidenceByEvent: Record<string, EventEvidence>,
  momentumScore: number,
  now: Date = new Date()
): ScenarioEvidence {
  const supporting = rows.filter((r) => r.supports.includes(scenarioId));
  const checked = supporting.filter((r) => evidenceByEvent[r.eventId]?.checked).length;
  const since = supporting.reduce<string | null>((min, r) => (r.trackedSince && (!min || r.trackedSince < min) ? r.trackedSince : min), null);
  const base = { tracked: supporting.length, checked, since };
  if (supporting.length === 0) return { kind: "no_events", ...base };
  if (checked === 0) return { kind: "unchecked", ...base };
  if (momentumScore !== 0) return { kind: "ok", ...base };
  const ageDays = since ? (now.getTime() - new Date(since).getTime()) / 86_400_000 : 0;
  return { kind: ageDays >= MIN_DAYS_FOR_TREND ? "ok" : "too_early", ...base };
}

/** The momentum word and arrow to show, or an honest "not enough" when the evidence isn't there. */
export function momentumDisplay(m: MomentumResult | undefined, ev: ScenarioEvidence | undefined): { label: string; arrow: string; known: boolean; note: string | null } {
  if (!m || !ev || ev.kind === "no_events") return { label: "No events tracked", arrow: "–", known: false, note: "Link events to this future to start tracking it." };
  if (ev.kind === "unchecked") return { label: "Not enough information yet", arrow: "–", known: false, note: "None of its events has been checked against the news yet." };
  if (ev.kind === "too_early")
    return {
      label: "Too early to tell",
      arrow: "–",
      known: false,
      note: `Tracking started ${ev.since ? new Date(ev.since).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "recently"}. It needs a few more weeks before a trend means anything.`,
    };
  return { label: m.label, arrow: m.score >= 2 ? "↑" : m.score <= -2 ? "↓" : "→", known: true, note: null };
}

/** The route-health word to show for the target, or null when there isn't enough evidence to judge it. */
export function healthDisplay(h: HealthResult | undefined, ev: ScenarioEvidence | undefined): string | null {
  if (!h || !ev || ev.kind !== "ok") return null;
  return h.label;
}
