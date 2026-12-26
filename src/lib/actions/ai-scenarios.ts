"use server";

// Matrix backend — Step 5, Scenario logics (§8). "Build Scenario Matrix" confirm: locks in
// the 2 axes and generates all 4 quadrants in one shot, mirroring ai-signals.ts's
// suggestSignals shape (one function does the AI call AND the persistence). Axis
// naming/poles stay the existing client-side axisMeta() logic (axis-data.ts) — not
// reinvented here, out of scope for this build.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_SCENARIO_ARCHITECT } from "@/lib/ai/personas";
import { createClient } from "@/lib/supabase/server";
import { assertAxisCandidates } from "./matrix";
import { getOnboardingAnswers } from "./projects";
import { bothEndings } from "@/lib/onboarding/prompt-context";
import type { Database } from "@/lib/supabase/types";

type Quadrant = "TL" | "TR" | "BL" | "BR";
const QUAD_ORDER: Quadrant[] = ["TL", "TR", "BL", "BR"];
const QUAD_COLOR: Record<Quadrant, string> = { TL: "#3B82F6", TR: "#10B981", BL: "#EF4444", BR: "#F97316" };

const ScenarioLogicsSchema = z.object({
  scenarios: z
    .array(
      z.object({
        quadrant: z.enum(["TL", "TR", "BL", "BR"]),
        name: z.string(),
        tagline: z.string(),
        summary: z.string(),
        logic: z.string(),
        plausible: z.boolean(),
        implausibility_note: z.string().optional(),
      })
    )
    .length(4),
});

const SCENARIO_LOGICS_TASK_PROMPT = `${PERSONA_SCENARIO_ARCHITECT}

Task: Generate the 4 scenario logics for a 2x2 built from axis_a
(vertical) and axis_b (horizontal). A "logic" is the causal argument for
why that combination of pole outcomes is an internally consistent world
— not just a mashup of two adjectives.

Input: { focal_question, horizon, axis_a: {label, pole_pos, pole_neg},
         axis_b: {label, pole_pos, pole_neg},
         predetermined_signals: [{ title, body, category, expected: string | null }]
         /* expected = the end the team expects this force to settle on; null = not decided */,
         wildcard_signals: [...] /* optional shock disruptors you MAY reference in a
         scenario's narrative texture but must never fold into the axis logic itself —
         they are discrete, low-probability events, not part of the continuous 2x2 structure */,
         onboarding: { good: string|null, bad: string|null, turns: string|null } | null
         /* the user's own stated best/worst endings and turning points from onboarding —
         context only, never a reason to force a quadrant's logic */ }

Rules:
- When onboarding is given and a quadrant's combination of poles plausibly resembles the user's
  own stated good or bad ending, let it resonate — echo the texture, not necessarily the exact
  wording. Never force a contradiction between the axes' actual logic and onboarding just to
  make a quadrant match; the axis combination always wins.
- Produce exactly 4 scenarios, one per quadrant (TL/TR/BL/BR), each
  combining one pole of axis_a with one pole of axis_b. TL = axis_a
  pole_pos + axis_b pole_neg; TR = axis_a pole_pos + axis_b pole_pos;
  BL = axis_a pole_neg + axis_b pole_neg; BR = axis_a pole_neg + axis_b pole_pos.
- \`logic\` must explain the causal mechanism connecting the two poles
  into one coherent world in 1-2 sentences — if a quadrant combination
  is internally contradictory (e.g. both poles require the same
  precondition to differ), set \`plausible:false\` and explain why in
  \`implausibility_note\` instead of forcing a narrative.
- Weave in predetermined_signals where relevant — these hold true in
  ALL 4 quadrants and must not contradict any scenario's logic. When
  \`expected\` is given, the force has settled that way in every quadrant;
  never let a scenario assume the opposite end.
- \`name\`: 2-4 words, evocative and specific to THIS world — drawn from
  its two pole outcomes and the team's industry and question. No generic
  place-style names unrelated to the content, no company or person names.
- \`tagline\` <= 6 words, \`summary\` <= 2 sentences, no invented statistics.

Output schema:
{ scenarios: [{ quadrant: "TL"|"TR"|"BL"|"BR", name, tagline, summary,
                logic, plausible: boolean, implausibility_note?: string }] }`;

export interface AxisInput {
  signalId: string;
  label: string;
  polePos: string;
  poleNeg: string;
}

export type AxisRow = Database["public"]["Tables"]["axes"]["Row"];
export type ScenarioRow = Database["public"]["Tables"]["scenarios"]["Row"];

export interface BuildScenariosResult {
  axes: AxisRow;
  scenarios: ScenarioRow[];
}

export type ScenarioLogic = z.infer<typeof ScenarioLogicsSchema>["scenarios"][number];

// Shared by buildScenarios (persists) and reaxisPreview (doesn't persist) — both need the
// identical §8 grounding: predetermined/wildcard signals pulled from matrix_dots, scoped to
// the project, fed into the same scenario-logic prompt. `step` differs per caller so the
// ai_runs audit log can tell a committed build apart from a preview-only call.
async function generateScenarioLogics(
  step: string,
  projectId: string,
  axisA: AxisInput,
  axisB: AxisInput
): Promise<ScenarioLogic[]> {
  // Is this even a valid axis pair at all — the more fundamental precondition, checked
  // before whether they're independent of each other.
  await assertAxisCandidates(projectId, [axisA.signalId, axisB.signalId]);

  const supabase = createClient();

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("focal_question, refined_focal_question, horizon")
    .eq("id", projectId)
    .single();
  if (projectError) throw projectError;
  const focalQuestion = project.refined_focal_question ?? project.focal_question;

  // Predetermined forces hold true in every scenario (fixed context, not a variable) — read
  // from matrix_placements_v's derived quadrant (Matrix v2,
  // 0040_matrix_v2_placement_and_axis_functions.sql), never recomputed here. Wildcards are
  // surfaced as optional shock disruptors the model may reference in narrative texture but must
  // never fold into the axis logic (§8) — under Matrix v2 a wildcard is a property of an EVENT
  // (events.is_wildcard), not a force/signal bucket as it was pre-rebuild, so these now come
  // from the Signals Library's wildcard events rather than a signal classification.
  const { data: signals, error: signalsError } = await supabase
    .from("signals")
    .select("id, title, body, category")
    .eq("project_id", projectId);
  if (signalsError) throw signalsError;

  const { data: placements, error: placementsError } = await supabase
    .from("matrix_placements_v")
    .select("signal_id, quadrant, settled_pole")
    .eq("project_id", projectId);
  if (placementsError) throw placementsError;
  const placementBySignalId = new Map(placements.map((p) => [p.signal_id, p]));

  // The "Which way do you expect it to go?" answer (Matrix v4) travels with each force.
  const predeterminedSignals = signals
    .filter((s) => placementBySignalId.get(s.id)?.quadrant === "predetermined")
    .map((s) => ({ title: s.title, body: s.body, category: s.category, expected: placementBySignalId.get(s.id)?.settled_pole ?? null }));

  const { data: wildcardEvents, error: wildcardEventsError } = await supabase
    .from("events")
    .select("title, description, category")
    .eq("project_id", projectId)
    .eq("is_wildcard", true);
  if (wildcardEventsError) throw wildcardEventsError;
  // Last-resort category default, matching pole.ts's eventCategory() — a wildcard with no
  // category and no linked signal to borrow one from is rare enough not to warrant a second
  // query here; this is an AI-prompt label, not something rendered in the UI.
  const wildcardSignals = wildcardEvents.map((e) => ({ title: e.title, body: e.description ?? "", category: e.category ?? "Political" }));

  const onboarding = await getOnboardingAnswers(projectId);

  const output = await runStructured({
    step,
    projectId,
    taskPrompt: SCENARIO_LOGICS_TASK_PROMPT,
    input: {
      focal_question: focalQuestion,
      horizon: project.horizon,
      axis_a: { label: axisA.label, pole_pos: axisA.polePos, pole_neg: axisA.poleNeg },
      axis_b: { label: axisB.label, pole_pos: axisB.polePos, pole_neg: axisB.poleNeg },
      predetermined_signals: predeterminedSignals,
      wildcard_signals: wildcardSignals,
      onboarding: bothEndings(onboarding),
    },
    schema: ScenarioLogicsSchema,
    effort: "high",
    thinking: true,
  });

  return output.scenarios;
}

// POST .../scenarios/reaxis-preview — Re-axis modal step 2, before committing migration (§8).
// Generates the 4 scenario logics for a candidate new axis pair with the same predetermined/
// wildcard grounding as buildScenarios, but persists nothing (no axes/scenarios rows) — purely
// a preview for the user to review before choosing to apply the migration.
export async function reaxisPreview(input: { projectId: string; axisA: AxisInput; axisB: AxisInput }): Promise<{ scenarios: ScenarioLogic[] }> {
  const scenarios = await generateScenarioLogics("scenarios.reaxis_preview", input.projectId, input.axisA, input.axisB);
  return { scenarios };
}

export async function buildScenarios(input: {
  projectId: string;
  axisA: AxisInput;
  axisB: AxisInput;
  independenceState: "independent" | "correlated" | "uncertain";
  independenceRationale?: string[];
  requestedNames?: Partial<Record<Quadrant, string>>;
}): Promise<BuildScenariosResult> {
  if (input.independenceState !== "independent") {
    throw new Error(`Cannot build scenarios on ${input.independenceState} axes — the independence check must pass first.`);
  }

  const scenarios = await generateScenarioLogics("scenarios.build", input.projectId, input.axisA, input.axisB);

  const supabase = createClient();

  // Enforce the "max 2 active rows per project" invariant from the schema's own comment
  // (0001_schema.sql) — cheap guard against a retry; the real re-axis migration UI stays
  // out of scope for this build.
  const { error: deactivateError } = await supabase
    .from("axes")
    .update({ is_active: false })
    .eq("project_id", input.projectId)
    .eq("is_active", true);
  if (deactivateError) throw deactivateError;

  const { data: axesRow, error: axesError } = await supabase
    .from("axes")
    .insert({
      project_id: input.projectId,
      // Matches the existing modal's convention: axis A determines top/bottom (y), axis B
      // determines left/right (x) — see build-scenarios-modal.tsx's quadrant combos.
      x_signal_id: input.axisB.signalId,
      y_signal_id: input.axisA.signalId,
      x_label: input.axisB.label,
      y_label: input.axisA.label,
      independence_state: input.independenceState,
      independence_rationale: input.independenceRationale?.join(" ") ?? null,
      is_active: true,
    })
    .select()
    .single();
  if (axesError) throw axesError;

  const byQuadrant = new Map(scenarios.map((s) => [s.quadrant, s]));
  const scenarioInserts = QUAD_ORDER.map((quadrant) => {
    const s = byQuadrant.get(quadrant)!;
    const requestedName = input.requestedNames?.[quadrant];
    return {
      project_id: input.projectId,
      axes_id: axesRow.id,
      quadrant,
      name: requestedName && requestedName.trim() ? requestedName.trim() : s.name,
      tagline: s.tagline,
      summary: s.summary,
      color: QUAD_COLOR[quadrant],
      logic: s.logic,
      plausible: s.plausible,
      implausibility_note: s.implausibility_note ?? null,
    };
  });

  const { data: scenarioRows, error: scenariosError } = await supabase.from("scenarios").insert(scenarioInserts).select();
  if (scenariosError) throw scenariosError;

  revalidatePath("/matrix");
  return { axes: axesRow, scenarios: scenarioRows };
}
