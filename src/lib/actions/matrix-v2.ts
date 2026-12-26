"use server";

// Matrix v2 (design/handoff/2026-10-01/CLAUDE_CODE_MATRIX_V2_PROMPTS.md, Prompt 5) — real
// Supabase-backed data + api for the verbatim-ported MatrixV2 component. Placement is computed
// server-side by place_force (0040_matrix_v2_placement_and_axis_functions.sql); this file is a
// thin CRUD layer over that function plus axes/axis_headlines, matching the signals.ts/
// ai-signals.ts split already used elsewhere in this codebase (no AI calls here).
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { AXES_LOCKED } from "@/lib/matrix-mapping";
import { listStrategicChoices, type StrategicChoice } from "./choices";
import { listForceChecks } from "./force-checks";
import type { ForceCheck } from "@/lib/force-shape";
import type { Database } from "@/lib/supabase/types";

export type ImpactAnswer = "no" | "somewhat" | "completely";
export type Plausible = "both" | "a" | "b";

export interface MatrixPlacementRow {
  signalId: string;
  x: number;
  y: number;
  impactAnswer: ImpactAnswer | null;
  plausible: Plausible | null;
  confirmed: boolean;
  // Matrix v3 (0054): null = never answered with the choices question, so the UI shows the
  // star-rating or legacy-v2 note and asks again. [] = answered "None of these".
  choiceIds: string[] | null;
  bet: number | null;
  // Matrix v4 (0068): "drag" = placed by dragging, so x/y are the user's own; null = v2/v3.
  placedBy: "drag" | null;
}

export interface MatrixV2Data {
  placements: MatrixPlacementRow[];
  /** Matrix v3 — the project's strategic choices, archived ones included: a placement that
   *  references a removed choice still has to render it (greyed, "(removed)") in MXStakes. */
  choices: StrategicChoice[];
  /** The cached "is this actually a driving force?" verdict per force (0055). Formed in the
   *  background on the Signals page (page-signals.tsx), shown on each force's card there. */
  forceChecks: ForceCheck[];
  // [x_signal_id, y_signal_id] from the project's active `axes` row, nulls filtered out — so
  // a single picked axis comes back as a 1-element array, matching MatrixV2's `axes` prop shape.
  axisIds: string[];
  // "<signalId>:<side>" -> eventId
  headlines: Record<string, string>;
}

// GET-equivalent: everything useMatrixV2 (store.tsx) needs in one round-trip.
export async function getMatrixV2Data(projectId: string): Promise<MatrixV2Data> {
  const supabase = createClient();

  const [placementsRes, axesRes, headlinesRes, choices, forceChecks] = await Promise.all([
    supabase.from("matrix_placements_v").select("signal_id, x, y, impact_answer, plausible, confirmed, choice_ids, bet, placed_by").eq("project_id", projectId),
    supabase.from("axes").select("x_signal_id, y_signal_id").eq("project_id", projectId).eq("is_active", true).maybeSingle(),
    supabase.from("axis_headlines").select("signal_id, side, event_id").eq("project_id", projectId),
    listStrategicChoices(projectId, { includeArchived: true }),
    listForceChecks(projectId),
  ]);
  if (placementsRes.error) throw placementsRes.error;
  if (axesRes.error) throw axesRes.error;
  if (headlinesRes.error) throw headlinesRes.error;

  return {
    placements: placementsRes.data.map((p) => ({
      signalId: p.signal_id,
      x: p.x,
      y: p.y,
      impactAnswer: p.impact_answer,
      plausible: p.plausible,
      confirmed: p.confirmed,
      choiceIds: p.choice_ids,
      bet: p.bet,
      placedBy: p.placed_by,
    })),
    choices,
    forceChecks,
    axisIds: axesRes.data ? [axesRes.data.x_signal_id, axesRes.data.y_signal_id].filter((id): id is string => !!id) : [],
    headlines: Object.fromEntries(headlinesRes.data.map((h) => [`${h.signal_id}:${h.side}`, h.event_id])),
  };
}

function toPlacementRow(row: Database["public"]["Tables"]["matrix_placements"]["Row"]): MatrixPlacementRow {
  return {
    signalId: row.signal_id,
    x: row.x,
    y: row.y,
    impactAnswer: row.impact_answer,
    plausible: row.plausible,
    confirmed: row.confirmed,
    choiceIds: row.choice_ids,
    bet: row.bet,
    placedBy: row.placed_by,
  };
}

// Matrix v4 (2026-12-26): placements are written only by placeForceDrag below. The v2 and v3
// writers (rpc place_force / place_force_v3) had no callers left and were removed; the database
// functions stay, and their rows still validate (0068's trigger keeps both branches).
// Matrix v4 — rpc place_force_drag (0068_matrix_v4_drag.sql). The client sends where the force
// was dropped and, for a force on the left ("I can call it"), which end it settles on; the server
// clamps, derives impact_answer, normalises plausible and keeps any existing choice links. The
// returned row is what the circle reconciles to.
export async function placeForceDrag(projectId: string, signalId: string, x: number, y: number, plausible: Plausible | null): Promise<MatrixPlacementRow> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("place_force_drag", {
    p_project: projectId,
    p_signal: signalId,
    p_x: x,
    p_y: y,
    p_plausible: plausible,
  });
  if (error) throw error;
  revalidatePath("/matrix");
  return toPlacementRow(data);
}

// api.setAxes — rpc set_axes, which validates both ids are critical-quadrant forces and stages
// them into the EXISTING `axes` table (see 0040's comment for why there's no scenario_axes
// table). Never touches independence_state — checkAxisIndependence/buildScenarios (ai-matrix.ts/
// ai-scenarios.ts) still own that, unchanged by Matrix v2.
export async function setScenarioAxes(projectId: string, ids: string[]): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("set_axes", { p_project: projectId, p_ids: ids });
  if (error) {
    if (error.message.includes(AXES_LOCKED)) throw new Error(AXES_LOCKED);
    throw error;
  }
  revalidatePath("/matrix");
  return [data.x_signal_id, data.y_signal_id].filter((id): id is string => !!id);
}

// api.setHeadline — plain upsert; 0039's enforce_axis_headline_event trigger (not this function)
// is what actually guards the event/side/wildcard/project invariants.
export async function setAxisHeadline(projectId: string, signalId: string, side: "a" | "b", eventId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("axis_headlines").upsert({ project_id: projectId, signal_id: signalId, side, event_id: eventId }, { onConflict: "project_id,signal_id,side" });
  if (error) throw error;
  revalidatePath("/matrix");
}
