"use server";

// Matrix v3's strategic choices — plain CRUD over strategic_choices
// (0054_matrix_v3_strategic_choices.sql). The AI drafter lives in ai-choices.ts, same split as
// matrix-v2.ts vs ai-matrix.ts: no model call ever happens in this file.
//
// Choices are archived, never deleted: matrix_placements.choice_ids references these ids, and a
// placement has to stay readable ("changes 3 of your choices") after one is removed from the
// active list. Readers that need the removed ones — MXStakes greys them out as "(removed)" —
// ask for them explicitly with includeArchived.
import { createClient } from "@/lib/supabase/server";
import { listChoicesWith, type StrategicChoice } from "@/lib/choices/draft-core";

export type { StrategicChoice };

export async function listStrategicChoices(projectId: string, opts?: { includeArchived?: boolean }): Promise<StrategicChoice[]> {
  return listChoicesWith(createClient(), projectId, opts?.includeArchived ?? false);
}

/**
 * api.setChoices — diffs the submitted list against what's stored (Prompt 5). New rows are
 * inserted as 'user', edited titles/details are updated, and anything the list dropped is
 * archived. Position is taken from the submitted order, so the caller's ordering is what
 * everyone sees next.
 *
 * Returns the project's active choices as they now stand, so the caller can reconcile its
 * optimistic state against the server rather than guessing the ids it just created.
 */
export async function setStrategicChoices(
  projectId: string,
  choices: { id?: string; title: string; detail?: string | null }[]
): Promise<StrategicChoice[]> {
  const supabase = createClient();

  const current = await listStrategicChoices(projectId);
  const currentById = new Map(current.map((c) => [c.id, c]));
  const keptIds = new Set(choices.map((c) => c.id).filter((id): id is string => !!id));

  const inserts = choices
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.id || !currentById.has(c.id))
    .map(({ c, i }) => ({
      project_id: projectId,
      title: c.title.trim(),
      detail: c.detail?.trim() || null,
      position: i,
      // Every row this path creates came from the user typing it into "+ Add a choice" — the
      // drafter is the only writer that ever sets source 'ai'.
      source: "user" as const,
    }));

  const updates = choices
    .map((c, i) => ({ c, i }))
    .filter(({ c, i }) => {
      if (!c.id) return false;
      const existing = currentById.get(c.id);
      if (!existing) return false;
      return existing.title !== c.title.trim() || (existing.detail ?? null) !== (c.detail?.trim() || null) || existing.position !== i;
    });

  const removed = current.filter((c) => !keptIds.has(c.id));

  if (inserts.length > 0) {
    const { error } = await supabase.from("strategic_choices").insert(inserts);
    if (error) throw error;
  }

  for (const { c, i } of updates) {
    const { error } = await supabase
      .from("strategic_choices")
      .update({ title: c.title.trim(), detail: c.detail?.trim() || null, position: i, updated_at: new Date().toISOString() })
      .eq("id", c.id!)
      .eq("project_id", projectId);
    if (error) throw error;
  }

  if (removed.length > 0) {
    const { error } = await supabase
      .from("strategic_choices")
      .update({ archived_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .in(
        "id",
        removed.map((c) => c.id)
      )
      .eq("project_id", projectId);
    if (error) throw error;
  }

  return listStrategicChoices(projectId);
}

/**
 * The project's active choices ordered by exposure — how many confirmed placements say the
 * choice would change — most exposed first. Same ordering MXStakes shows, reused by the AI
 * prompts that ground a scenario in "which of our decisions this world actually touches".
 */
export async function listChoicesByExposure(projectId: string): Promise<{ choice: StrategicChoice; forceCount: number }[]> {
  const supabase = createClient();

  const [choices, placementsRes] = await Promise.all([
    listStrategicChoices(projectId),
    supabase.from("matrix_placements").select("choice_ids").eq("project_id", projectId).eq("confirmed", true),
  ]);
  if (placementsRes.error) throw placementsRes.error;

  const counts = new Map<string, number>();
  for (const p of placementsRes.data) {
    for (const id of p.choice_ids ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return choices
    .map((choice) => ({ choice, forceCount: counts.get(choice.id) ?? 0 }))
    .sort((a, b) => b.forceCount - a.forceCount || a.choice.position - b.choice.position);
}
