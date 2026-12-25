"use server";

// One-time Matrix v3 migration (design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md,
// Prompt 7) — brings projects built on Matrix v2 onto the choices question.
//
// Same convention as pole-backfill.ts / indicators-retirement-seed.ts: a plain admin-client
// function, dry-run by default, safe to rerun, triggered once by an admin (a temporary script
// or route), never wired into a cron. Now run from /admin's Maintenance card by a super admin.
//
// For every project with matrix placements but no strategic choices, it drafts the choices. It
// deliberately does NOT invent choice_ids for existing placements: nobody but the user can say
// which choices a force would change, so choice_ids stays null and the Matrix shows each such
// placement the amber "Placed earlier with the old question" note until it's re-answered. What
// it CAN carry over is Question 2 — `plausible` already encodes the same judgment at lower
// resolution — so `bet` is pre-filled from it (a → 1, b → 5, both → 3) and the user only has
// to answer Question 1.
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError } from "@/lib/ai/errors";
import { draftChoicesWith, CHOICE_COUNT } from "@/lib/choices/draft-core";

export interface ChoicesBackfillRow {
  projectId: string;
  projectName: string;
  placements: number;
  choicesCreated: number;
  betsPrefilled: number;
  /** Placements still needing Question 1 re-answered (choice_ids null and confirmed). */
  flaggedForReanswer: number;
  error?: string;
}

const BET_FROM_PLAUSIBLE: Record<string, number> = { a: 1, b: 5, both: 3 };

export async function backfillStrategicChoices(options: { apply: boolean }): Promise<ChoicesBackfillRow[]> {
  // Triggered from /admin (POST /api/admin/backfill-choices). Checked here as well as in the
  // route: this is an exported server action that runs on the service-role client, so it must
  // refuse anyone but a super admin no matter how it gets called.
  const { data: isSuperAdmin, error: authError } = await createClient().rpc("is_super_admin");
  if (authError) throw authError;
  if (!isSuperAdmin) throw new ForbiddenError("Super admin access required.");

  const supabase = createAdminClient();

  const { data: placements, error: placementsError } = await supabase
    .from("matrix_placements")
    .select("project_id, signal_id, confirmed, plausible, bet, choice_ids");
  if (placementsError) throw placementsError;
  if (placements.length === 0) return [];

  // Array.from, not [...set] — this project's tsconfig target predates downlevelIteration.
  const projectIds = Array.from(new Set(placements.map((p) => p.project_id)));

  const [projectsRes, choicesRes] = await Promise.all([
    supabase.from("projects").select("id, name").in("id", projectIds),
    supabase.from("strategic_choices").select("project_id").in("project_id", projectIds).is("archived_at", null),
  ]);
  if (projectsRes.error) throw projectsRes.error;
  if (choicesRes.error) throw choicesRes.error;

  const nameById = new Map(projectsRes.data.map((p) => [p.id, p.name]));
  const hasChoices = new Set(choicesRes.data.map((c) => c.project_id));

  const rows: ChoicesBackfillRow[] = [];

  for (const projectId of projectIds) {
    const mine = placements.filter((p) => p.project_id === projectId);
    // Only a confirmed row has an answer worth carrying over; an unconfirmed one is a
    // star-rating backfill that was never answered at all.
    const needsBet = mine.filter((p) => p.confirmed && p.bet === null && p.plausible !== null);
    const row: ChoicesBackfillRow = {
      projectId,
      projectName: nameById.get(projectId) ?? "(unknown project)",
      placements: mine.length,
      choicesCreated: 0,
      betsPrefilled: 0,
      flaggedForReanswer: mine.filter((p) => p.confirmed && p.choice_ids === null).length,
    };

    if (!hasChoices.has(projectId)) {
      if (options.apply) {
        try {
          row.choicesCreated = (await draftChoicesWith(supabase, projectId)).length;
        } catch (err) {
          row.error = err instanceof Error ? err.message : String(err);
        }
      } else {
        // Dry run: the drafter would create exactly CHOICE_COUNT rows.
        row.choicesCreated = CHOICE_COUNT;
      }
    }

    if (options.apply) {
      for (const p of needsBet) {
        const { error } = await supabase
          .from("matrix_placements")
          .update({ bet: BET_FROM_PLAUSIBLE[p.plausible!] })
          .eq("project_id", projectId)
          .eq("signal_id", p.signal_id);
        if (error) {
          row.error = error.message;
          break;
        }
        row.betsPrefilled += 1;
      }
    } else {
      row.betsPrefilled = needsBet.length;
    }

    rows.push(row);
  }

  return rows;
}
