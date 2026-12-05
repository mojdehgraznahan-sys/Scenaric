"use server";

// Plain CRUD over force_checks (0055) — the cached "is this actually a driving force?" verdict.
// The judgment that produces a row lives in ai-force-qualify.ts, same ai-X / X split as
// matrix-v2.ts vs ai-matrix.ts: no model call ever happens in this file.
//
// The ForceCheck shape and its row mapper live in lib/force-shape.ts, not here — this is a
// "use server" module, so it may only export async functions.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toForceCheck, type ForceCheck } from "@/lib/force-shape";

export async function listForceChecks(projectId: string): Promise<ForceCheck[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("force_checks").select("*").eq("project_id", projectId);
  if (error) throw error;
  return data.map(toForceCheck);
}

/**
 * "Keep as is" — the user has seen the verdict and chosen to leave the force alone. It stays
 * dismissed across reselections, but not across edits: changing the force's wording makes the
 * verdict stale, and re-running it writes a fresh row with dismissed_at null (see
 * ai-force-qualify.ts). Disagreeing with the gate is a legitimate answer; being nagged about a
 * force you have already judged is not.
 */
export async function dismissForceCheck(projectId: string, signalId: string): Promise<ForceCheck | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("force_checks")
    .update({ dismissed_at: new Date().toISOString() })
    .eq("project_id", projectId)
    .eq("signal_id", signalId)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  revalidatePath("/matrix");
  return data ? toForceCheck(data) : null;
}
