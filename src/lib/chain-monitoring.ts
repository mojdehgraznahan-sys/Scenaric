// Monitoring tracks each future's chain by default (2026-12-26; migration 0070).
//
// A future's chain (the Storyline "walk back": chain_events for one scenario and target year) is
// the team's own account of how that future would arrive, event by event, each with an indicator
// and threshold to watch. Each chain event becomes a real event (events.created_via = 'chain',
// linked back through chain_events.promoted_event_id) and is tracked against ITS future only, so
// Monitoring can tell which future is arriving. Tracking every event against all four futures
// would tell it nothing.
//
// Re-syncing a chain:
//   - new chain event        → new real event, tracked for this future
//   - edited chain event     → its real event's wording, timing and early sign follow; likelihood
//                              and status are left alone after creation, because Monitoring
//                              re-scores those from the news. Only for events the chain made:
//                              a step that reuses an event kept on Signals (Phase 4 of the
//                              signals/events plan) is tracked, never reworded.
//   - removed chain event    → its real event stops being tracked for this future, but is kept
//                              (with its likelihood history), as decided 2026-12-26
//
// Pure helpers are exported for tests. Not "use server": takes the caller's client.
import type { createClient } from "@/lib/supabase/server";
import { STORYLINE_PHASES, type StorylinePhase } from "@/lib/decision-model";

type Client = ReturnType<typeof createClient>;

/** A chain runs from now to the target year, so its position maps onto the five phases. */
export function chainPhase(index: number, count: number): StorylinePhase {
  if (count <= 1) return "realized";
  const i = Math.min(STORYLINE_PHASES.length - 1, Math.floor((index / (count - 1)) * (STORYLINE_PHASES.length - 1) + 1e-9));
  return STORYLINE_PHASES[Math.max(0, i)];
}

export function chainLikelihood(score: number | null | undefined): "Low" | "Medium" | "High" | null {
  if (score == null) return null;
  return score <= 2 ? "Low" : score === 3 ? "Medium" : "High";
}

/** The chain event's indicator and threshold, as one "early sign" line. */
export function chainPrecursor(indicator: string | null | undefined, threshold: string | null | undefined): string | null {
  const i = (indicator ?? "").trim();
  const t = (threshold ?? "").trim();
  if (i && t) return `${i} (watch for: ${t})`;
  return i || t || null;
}

export interface ChainSyncResult {
  created: number;
  updated: number;
  untracked: number;
}

export async function syncChainToMonitoring(supabase: Client, projectId: string, scenarioId: string, targetYear: number): Promise<ChainSyncResult> {
  const result: ChainSyncResult = { created: 0, updated: 0, untracked: 0 };

  const { data: rows, error } = await supabase
    .from("chain_events")
    .select("id, year, title, why, indicator, threshold, likelihood, impact, promoted_event_id, sort")
    .eq("project_id", projectId)
    .eq("scenario_id", scenarioId)
    .eq("target_year", targetYear)
    .order("year")
    .order("sort");
  if (error) throw error;

  const promotedIds = rows.map((r) => r.promoted_event_id).filter((id): id is string => !!id);
  const { data: existing, error: existingError } = promotedIds.length
    ? await supabase.from("events").select("id, title, description, window_label, precursor, created_via").eq("project_id", projectId).in("id", promotedIds)
    : { data: [] as { id: string; title: string; description: string | null; window_label: string | null; precursor: string | null; created_via: string }[], error: null };
  if (existingError) throw existingError;
  const existingById = new Map(existing.map((e) => [e.id, e]));

  const keep = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const wording = {
      title: row.title,
      description: row.why || null,
      window_label: String(row.year),
      precursor: chainPrecursor(row.indicator, row.threshold),
    };
    let eventId = row.promoted_event_id && existingById.has(row.promoted_event_id) ? row.promoted_event_id : null;

    if (eventId) {
      const before = existingById.get(eventId)!;
      const reworded = before.title !== wording.title || before.description !== wording.description || before.window_label !== wording.window_label || before.precursor !== wording.precursor;
      // Only an event the chain made follows the chain's wording; the team's own Signals event
      // that a step reuses is tracked below but never reworded.
      if (before.created_via === "chain" && reworded) {
        const { error: updateError } = await supabase.from("events").update(wording).eq("id", eventId).eq("project_id", projectId);
        if (updateError) throw updateError;
        result.updated++;
      }
    } else {
      const { data: created, error: insertError } = await supabase
        .from("events")
        .insert({
          project_id: projectId,
          ...wording,
          status: "possible",
          likelihood: chainLikelihood(row.likelihood),
          impact: row.impact,
          created_via: "chain",
        })
        .select("id")
        .single();
      if (insertError) throw insertError;
      eventId = created.id;
      const { error: linkBackError } = await supabase.from("chain_events").update({ promoted_event_id: eventId }).eq("id", row.id).eq("project_id", projectId);
      if (linkBackError) throw linkBackError;
      result.created++;
    }

    keep.add(eventId);
    const { error: trackError } = await supabase
      .from("event_scenario_links")
      .upsert({ project_id: projectId, event_id: eventId, scenario_id: scenarioId, phase: chainPhase(i, rows.length) }, { onConflict: "event_id,scenario_id" });
    if (trackError) throw trackError;
  }

  // Chain events no longer in this chain: stop tracking them for this future, keep the event.
  const { data: tracked, error: trackedError } = await supabase.from("event_scenario_links").select("event_id").eq("project_id", projectId).eq("scenario_id", scenarioId);
  if (trackedError) throw trackedError;
  const candidates = tracked.map((t) => t.event_id).filter((id) => !keep.has(id));
  if (candidates.length > 0) {
    const { data: chainMade, error: chainMadeError } = await supabase.from("events").select("id").eq("project_id", projectId).eq("created_via", "chain").in("id", candidates);
    if (chainMadeError) throw chainMadeError;
    const drop = chainMade.map((e) => e.id);
    if (drop.length > 0) {
      const { error: dropError } = await supabase.from("event_scenario_links").delete().eq("project_id", projectId).eq("scenario_id", scenarioId).in("event_id", drop);
      if (dropError) throw dropError;
      result.untracked += drop.length;
    }
  }
  return result;
}

/** Best-effort wrapper for the chain save paths: a failed sync is logged, never thrown. */
export async function syncChainQuietly(supabase: Client, projectId: string, scenarioId: string, targetYear: number): Promise<void> {
  try {
    await syncChainToMonitoring(supabase, projectId, scenarioId, targetYear);
  } catch (err) {
    console.error("[chain-monitoring] couldn't sync chain to Monitoring", scenarioId, err instanceof Error ? err.message : err);
  }
}
