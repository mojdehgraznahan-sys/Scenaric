"use server";

// Signals CRUD — backend build order §14 item 4c Phase 1. RLS (supabase/migrations/0003_rls.sql)
// only scopes to the caller's org, not to one specific project within it — every query here
// still needs its own explicit project_id filter (see updateSignal/deleteSignal below).
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

export type SignalRow = Database["public"]["Tables"]["signals"]["Row"];
export type SteepCategory = SignalRow["category"];
export type SignalOrigin = SignalRow["origin"];
export type SignalWithGrounding = SignalRow & { groundedInsightIds: string[] };

export async function listSignals(projectId: string): Promise<SignalWithGrounding[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("signals")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const { data: links, error: linksError } = await supabase
    .from("signal_insight_links")
    .select("signal_id, insight_id")
    .eq("project_id", projectId);
  if (linksError) throw linksError;

  const groundedBySignal = new Map<string, string[]>();
  for (const link of links) {
    const existing = groundedBySignal.get(link.signal_id);
    if (existing) existing.push(link.insight_id);
    else groundedBySignal.set(link.signal_id, [link.insight_id]);
  }

  return data.map((row) => ({ ...row, groundedInsightIds: groundedBySignal.get(row.id) ?? [] }));
}

export async function createSignal(input: {
  projectId: string;
  category: SteepCategory;
  source: string;
  title: string;
  // The signal as a plain question whose answers are its two ends (0080). Optional.
  question?: string | null;
  // A force can go two ways over the horizon — every new signal names both from creation
  // (Signals Library v2's Add Force modal collects them; AI-proposed forces from "Group into
  // forces" name them too). See src/lib/types.ts's Signal.poleA/poleB.
  poleA: string;
  poleB: string;
  body?: string;
  impact?: number | null;
  uncertainty?: "Low" | "Medium" | "High" | null;
  origin?: SignalOrigin;
  // Insight ids this signal is grounded in (e.g. from the Ask AI chat's suggested_signal,
  // or the Knowledge Base merge-into-signal flow) — persisted to signal_insight_links.
  // Failures here are logged, not thrown: the signal itself already inserted successfully
  // and shouldn't be undone by a grounding-metadata problem (same call as suggestSignals).
  groundedInsightIds?: string[];
}): Promise<SignalRow> {
  const supabase = createClient();
  const row: Database["public"]["Tables"]["signals"]["Insert"] = {
    project_id: input.projectId,
    category: input.category,
    source: input.source,
    title: input.title,
    pole_a: input.poleA,
    pole_b: input.poleB,
    body: input.body ?? "",
    impact: input.impact ?? null,
    uncertainty: input.uncertainty ?? null,
    origin: input.origin ?? "user",
  };
  let { data, error } = await supabase
    .from("signals")
    .insert(input.question ? { ...row, question: input.question } : row)
    .select()
    .single();
  // Before 0080 there's no question column: keep the signal, lose only the wording.
  if (error && input.question && (error.code === "PGRST204" || error.code === "42703")) {
    ({ data, error } = await supabase.from("signals").insert(row).select().single());
  }
  if (error) throw error;
  if (!data) throw new Error("The new signal couldn't be read back.");

  if (input.groundedInsightIds && input.groundedInsightIds.length > 0) {
    const { error: linkError } = await supabase.from("signal_insight_links").insert(
      input.groundedInsightIds.map((insightId) => ({ project_id: input.projectId, signal_id: data.id, insight_id: insightId }))
    );
    if (linkError) console.error("[signals] failed to persist grounded_in links", linkError);
  }

  revalidatePath("/signals");
  return data;
}

// RLS (0003_rls.sql) only scopes to the caller's org, not this specific project — a stale
// signal id from a sibling project in the same org would otherwise silently update/delete the
// wrong project's force. The explicit .eq("project_id", ...) plus .select().single() (which
// throws when 0 rows match) is what actually enforces "this id belongs to this project."
export async function updateSignal(input: {
  projectId: string;
  id: string;
  title?: string;
  body?: string;
  category?: SteepCategory;
  source?: string;
  poleA?: string;
  poleB?: string;
  impact?: number | null;
  uncertainty?: "Low" | "Medium" | "High" | null;
}): Promise<SignalRow> {
  const supabase = createClient();
  const { id, projectId, poleA, poleB, ...fields } = input;
  const { data, error } = await supabase
    .from("signals")
    .update({ ...fields, ...(poleA !== undefined ? { pole_a: poleA } : {}), ...(poleB !== undefined ? { pole_b: poleB } : {}) })
    .eq("id", id)
    .eq("project_id", projectId)
    .select()
    .single();
  if (error) throw error;
  // A question worded for the old title or ends no longer matches: clear it, so the card shows
  // the title until it's worded again. Best-effort: before 0080 there's no column to clear.
  if (input.title !== undefined || poleA !== undefined || poleB !== undefined) {
    const { error: clearError } = await supabase.from("signals").update({ question: null }).eq("id", id).eq("project_id", projectId);
    if (clearError) console.error("[signals] couldn't clear an out-of-date question", clearError.message);
    else data.question = null;
  }
  revalidatePath("/signals");
  return data;
}

export async function deleteSignal(projectId: string, id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("signals").delete().eq("id", id).eq("project_id", projectId).select("id").single();
  if (error) throw error;
  revalidatePath("/signals");
}
