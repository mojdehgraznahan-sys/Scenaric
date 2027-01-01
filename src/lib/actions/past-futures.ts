"use server";

// Past futures (2026-12-26). "Change axes" (reaxis-modal.tsx) builds four new futures and then
// archives the previous four (scenarios.is_archived) — kept, never deleted, but every page hides
// them. This lists those archived sets, can bring one back, and tidies a project left with two
// active sets (a change of axes that built the new four but couldn't put the old ones away).
//
// A "set" is the scenarios that share one axes row (scenarios.axes_id): the two forces they were
// built on. Which set is live follows the axes row's is_active flag, as everywhere else.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ValidationError } from "@/lib/ai/errors";

export interface PastFuture {
  id: string;
  quadrant: string;
  name: string;
  tagline: string | null;
  summary: string | null;
  logic: string | null;
  color: string | null;
}

export interface PastFutureSet {
  axesId: string;
  builtAt: string;
  /** The two forces the set was built on (labels as saved then; the forces may since be gone). */
  xLabel: string | null;
  yLabel: string | null;
  /** Both forces still exist, so the set can be brought back. */
  restorable: boolean;
  futures: PastFuture[];
}

const QUAD_ORDER = ["TL", "TR", "BL", "BR"];

export async function listPastFutures(projectId: string): Promise<PastFutureSet[]> {
  const supabase = createClient();
  const { data: rows, error } = await supabase
    .from("scenarios")
    .select("id, axes_id, quadrant, name, tagline, summary, logic, color, created_at")
    .eq("project_id", projectId)
    .eq("is_archived", true);
  if (error) throw error;
  const withAxes = rows.filter((r): r is typeof r & { axes_id: string } => !!r.axes_id);
  if (withAxes.length === 0) return [];

  const axesIds = Array.from(new Set(withAxes.map((r) => r.axes_id)));
  const { data: axesRows, error: axesError } = await supabase.from("axes").select("id, x_signal_id, y_signal_id, x_label, y_label, created_at").in("id", axesIds);
  if (axesError) throw axesError;
  const axesById = new Map(axesRows.map((a) => [a.id, a]));

  const sets: PastFutureSet[] = axesIds.map((axesId) => {
    const a = axesById.get(axesId);
    const futures = withAxes
      .filter((r) => r.axes_id === axesId)
      .sort((x, y) => QUAD_ORDER.indexOf(x.quadrant) - QUAD_ORDER.indexOf(y.quadrant))
      .map((r) => ({ id: r.id, quadrant: r.quadrant, name: r.name, tagline: r.tagline, summary: r.summary, logic: r.logic, color: r.color }));
    return {
      axesId,
      builtAt: a?.created_at ?? withAxes.find((r) => r.axes_id === axesId)!.created_at,
      xLabel: a?.x_label ?? null,
      yLabel: a?.y_label ?? null,
      restorable: !!(a?.x_signal_id && a?.y_signal_id),
      futures,
    };
  });
  return sets.sort((x, y) => (x.builtAt < y.builtAt ? 1 : -1));
}

/**
 * Bring a past set back: the current futures move to Past futures, the chosen set becomes live,
 * and its axes row becomes the active one (so the Matrix shows its two forces again).
 */
export async function restorePastFutures(projectId: string, axesId: string): Promise<void> {
  const supabase = createClient();
  const { data: axes, error: axesError } = await supabase.from("axes").select("id, x_signal_id, y_signal_id").eq("id", axesId).eq("project_id", projectId).maybeSingle();
  if (axesError) throw axesError;
  if (!axes) throw new ValidationError("That set of futures isn't in this project.");
  if (!axes.x_signal_id || !axes.y_signal_id) {
    throw new ValidationError("One of the two signals this set was built on has been deleted, so it can't be brought back.");
  }

  // Order matters for a half-finished restore: archive the live set first, so a failure part-way
  // leaves no futures showing (recoverable from here) rather than two sets mixed together.
  const { error: archiveError } = await supabase.from("scenarios").update({ is_archived: true }).eq("project_id", projectId).eq("is_archived", false);
  if (archiveError) throw archiveError;
  const { error: restoreError } = await supabase.from("scenarios").update({ is_archived: false }).eq("project_id", projectId).eq("axes_id", axesId);
  if (restoreError) throw restoreError;
  const { error: deactivateError } = await supabase.from("axes").update({ is_active: false }).eq("project_id", projectId).eq("is_active", true);
  if (deactivateError) throw deactivateError;
  const { error: activateError } = await supabase.from("axes").update({ is_active: true }).eq("id", axesId).eq("project_id", projectId);
  if (activateError) throw activateError;

  revalidatePath("/futures");
  revalidatePath("/matrix");
}

/**
 * More than one set of futures is live (a change of axes built the new four but couldn't archive
 * the old ones). Keep the set on the active axes row — the newest build — and archive the rest.
 * Returns how many futures were moved to Past futures.
 */
export async function keepNewestFutures(projectId: string): Promise<number> {
  const supabase = createClient();
  const { data: live, error } = await supabase.from("scenarios").select("id, axes_id").eq("project_id", projectId).eq("is_archived", false);
  if (error) throw error;
  const axesIds = Array.from(new Set(live.map((s) => s.axes_id).filter((id): id is string => !!id)));
  if (axesIds.length <= 1) return 0;

  const { data: axesRows, error: axesError } = await supabase.from("axes").select("id, is_active, created_at").in("id", axesIds);
  if (axesError) throw axesError;
  const keep = axesRows.find((a) => a.is_active)?.id ?? [...axesRows].sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0]?.id;
  if (!keep) return 0;

  const toArchive = live.filter((s) => s.axes_id !== keep).map((s) => s.id);
  if (toArchive.length === 0) return 0;
  const { error: archiveError } = await supabase.from("scenarios").update({ is_archived: true }).eq("project_id", projectId).in("id", toArchive);
  if (archiveError) throw archiveError;

  revalidatePath("/futures");
  return toArchive.length;
}
