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

export interface StrategicChoice {
  id: string;
  title: string;
  detail: string | null;
  position: number;
  source: "ai" | "user";
  archived: boolean;
}

export async function listStrategicChoices(projectId: string, opts?: { includeArchived?: boolean }): Promise<StrategicChoice[]> {
  const supabase = createClient();

  let query = supabase
    .from("strategic_choices")
    .select("id, title, detail, position, source, archived_at")
    .eq("project_id", projectId);
  if (!opts?.includeArchived) query = query.is("archived_at", null);

  const { data, error } = await query.order("position", { ascending: true });
  if (error) throw error;

  return data.map((c) => ({
    id: c.id,
    title: c.title,
    detail: c.detail,
    position: c.position,
    source: c.source,
    archived: c.archived_at !== null,
  }));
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
