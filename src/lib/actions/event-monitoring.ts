"use server";

// What's left after Narrative's retirement (design/storyline_handoff/) — listScenarioMonitoredEvents
// and removeEventFromMonitoring were exclusive to Narrative's own "Monitor events" picker and
// have been deleted along with it. addEventToMonitoring survives: Monitoring's live Ask-AI
// "+ Monitor this event" action (ask-ai.tsx, context="monitoring") still calls it — a thin
// wrapper over syncEventScenarioLink (storyline.ts), the direct successor to indicators.ts's
// createManualIndicator (0042_decision_layer.sql's documented retirement).
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { syncEventScenarioLink } from "./storyline";
import { ValidationError } from "@/lib/ai/errors";
import type { Phase } from "../storyline-mapping";
import { syncChainToMonitoring } from "@/lib/chain-monitoring";

export async function addEventToMonitoring(projectId: string, scenarioId: string, eventId: string, phase: Phase = "precursors"): Promise<void> {
  const supabase = createClient();
  await syncEventScenarioLink(supabase, projectId, scenarioId, eventId, phase);
  revalidatePath("/monitoring");
}

// Monitoring's "Track more events" panel (track-events-panel.tsx): track one of the project's
// events by linking it to the scenarios it signals. A tracked event is re-scored against the
// news and counts toward the Monitoring step (12 needed, compute_step_status in 0062/0065).
// Re-tracking is safe: links are upserted per (event, scenario).
export async function trackEvent(projectId: string, eventId: string, scenarioIds: string[]): Promise<void> {
  const ids = Array.from(new Set(scenarioIds));
  if (ids.length === 0) throw new ValidationError("Choose at least one future this event signals.");
  const supabase = createClient();
  const [{ data: event, error: eventError }, { data: scenarios, error: scenariosError }] = await Promise.all([
    supabase.from("events").select("id").eq("id", eventId).eq("project_id", projectId).maybeSingle(),
    supabase.from("scenarios").select("id").eq("project_id", projectId).in("id", ids),
  ]);
  if (eventError) throw eventError;
  if (scenariosError) throw scenariosError;
  if (!event) throw new ValidationError("That event isn't in this project.");
  if (scenarios.length !== ids.length) throw new ValidationError("One of those futures isn't in this project.");
  for (const scenarioId of ids) await syncEventScenarioLink(supabase, projectId, scenarioId, eventId, "precursors");
  revalidatePath("/monitoring");
}

// Stops tracking an event: removes its links to every scenario. The event itself stays.
export async function untrackEvent(projectId: string, eventId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("event_scenario_links").delete().eq("project_id", projectId).eq("event_id", eventId);
  if (error) throw error;
  revalidatePath("/monitoring");
}

/**
 * Brings Monitoring up to date with every live future's chain (0070): chains saved before this
 * existed, or edited somewhere that didn't sync. Called when Monitoring opens; cheap (no AI), and
 * a no-op when everything already matches. Returns how many events it started tracking.
 * Before migration 0070 the inserts are refused; that's caught per future and logged.
 */
export async function syncChainsToMonitoring(projectId: string): Promise<{ created: number; untracked: number }> {
  const supabase = createClient();
  const [{ data: scenarios, error }, { data: state }] = await Promise.all([
    supabase.from("scenarios").select("id").eq("project_id", projectId).eq("is_archived", false),
    supabase.from("futures_state").select("target_year").eq("project_id", projectId).maybeSingle(),
  ]);
  if (error) throw error;
  const total = { created: 0, untracked: 0 };
  for (const s of scenarios) {
    // The chain for the Futures page's chosen year; else the most recent one this future has.
    let targetYear = state?.target_year ?? null;
    if (targetYear == null) {
      const { data: latest } = await supabase.from("chain_events").select("target_year").eq("scenario_id", s.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      targetYear = latest?.target_year ?? null;
    }
    if (targetYear == null) continue;
    try {
      const r = await syncChainToMonitoring(supabase, projectId, s.id, targetYear);
      total.created += r.created;
      total.untracked += r.untracked;
    } catch (err) {
      console.error("[monitoring] chain sync failed", s.id, err instanceof Error ? err.message : err);
    }
  }
  if (total.created || total.untracked) revalidatePath("/monitoring");
  return total;
}
