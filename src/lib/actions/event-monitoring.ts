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
