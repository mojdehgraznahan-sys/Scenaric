"use server";

// Matrix "Ask anything…" chat (Matrix Phase 3, design/parked_work_2026-12-23/README.md §3) — a
// project-scoped variant of the grounded-chat + confirm-before-save pattern in
// ai-monitoring-chat.ts, sitting alongside the six fixed Matrix tasks (ai-matrix-tasks.ts), never
// replacing them.
//
// THE RULE: this chat may ask, explain and propose a reframe. It may NEVER place a force, rank
// one, or tell the user which quadrant something belongs in. Step 4 (rank forces) is the team's
// own judgment — SCHWARTZ_METHODOLOGY_SKILL.md records it as closed-book and deterministic — so
// the model explains the two questions and the consequences of the team's answers, and asks
// questions back, but the placement is always the user's click (MXAssess, or Ask AI's
// "Walk me through ranking this force", both through place_force_v3).
//
// Closed-book: no webSearch. The one thing it can propose is `suggested_force_reframe` — new
// wording for ONE existing force, validated against the same shape rules the force check uses
// (force-shape.ts) and dropped if it fails. Never written here: the user clicks "Use this
// wording" in ask-ai.tsx, which goes through updateSignal + qualifyForce exactly like the
// force-check banner's own reframe.
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_UNCERTAINTY_CARTOGRAPHER } from "@/lib/ai/personas";
import { FORCE_FRAMING_RULES } from "./force-writing-rules";
import { forceShapeProblem } from "@/lib/force-shape";
import { listStrategicChoices } from "./choices";

const MatrixChatSchema = z.object({
  answer: z.string(),
  cites: z.array(z.string()),
  suggested_force_reframe: z
    .object({
      signal_id: z.string(),
      title: z.string(),
      pole_a: z.string(),
      pole_b: z.string(),
      rationale: z.string(),
    })
    .optional()
    .nullable(),
});

const MATRIX_CHAT_TASK_PROMPT = `${PERSONA_UNCERTAINTY_CARTOGRAPHER}

Task: Answer the user's question about their Impact x Uncertainty
matrix — grounded strictly in the forces, placements, choices and events supplied. Never answer
from general industry knowledge as if it were project fact.

How the grid works (explain it in these terms when asked). The team drags each force onto a
2x2 grid themselves:
- Up/down: how much would it change their plans? (impact: "a lot" / "somewhat" / "hardly")
- Left/right: can they tell which way it will go by the horizon, or could it go either way?
- Quadrants, always by their plain names: critical = "Shapes your futures" (big and could go
  either way; the two that define the four futures are picked from here); predetermined = "Plan
  around it" (big, and they can tell which way; settled_pole is the end they expect, true in all
  four futures); monitor = "Keep an eye on it"; background = "Set aside".

Input: { question, focal_question, horizon, choices: string[],
  forces: [{ id, title, pole_a, pole_b, placed: boolean, quadrant: string | null,
    impact: "a lot"|"somewhat"|"hardly"|null, settled_pole: string | null }],
  axes: string[] /* titles of the current scenario axes */,
  selected_force: null | { id, title, body, pole_a, pole_b,
    events_toward_a: string[], events_toward_b: string[],
    force_check: null | { verdict: "force"|"event"|"ambiguous", reason: string } } }

Rules — the non-negotiable one first:
- NEVER place, rank or score a force, and NEVER say which quadrant a force should go in or which
  way it will go. That is the team's judgment. You may explain what a placement would mean, point
  to evidence on both sides, and ask the user ONE question back that would help them decide.
- Answer ONLY from the input. Name forces, choices and events exactly as given. If the question
  needs something not here, say so plainly and name the page that has it.
- cites lists the force ids your answer relied on.
- Keep answers under ~120 words unless asked for depth.
- suggested_force_reframe: ONLY when the user asks whether something is really a force, or asks
  for better wording, and ONLY for a force in \`forces\` (signal_id copied verbatim). Follow the
  title/pole rules below exactly. Otherwise omit it.

${FORCE_FRAMING_RULES}

Output schema: { answer: string, cites: string[],
  suggested_force_reframe?: { signal_id, title, pole_a, pole_b, rationale } }`;

export interface MatrixChatResult {
  answer: string;
  cites: string[];
  suggestedReframe?: {
    signalId: string;
    currentTitle: string;
    currentPoles: [string, string];
    title: string;
    poleA: string;
    poleB: string;
    rationale: string;
  };
}

export async function askMatrixChat(input: { projectId: string; question: string; signalId: string | null }): Promise<MatrixChatResult> {
  const supabase = createClient();
  const { projectId } = input;

  const [projectRes, signalsRes, placementsRes, axesRes, choices] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon").eq("id", projectId).single(),
    supabase.from("signals").select("id, title, body, pole_a, pole_b").eq("project_id", projectId),
    supabase.from("matrix_placements_v").select("signal_id, confirmed, quadrant, impact_answer, settled_pole").eq("project_id", projectId),
    supabase.from("axes").select("x_signal_id, y_signal_id").eq("project_id", projectId).eq("is_active", true).maybeSingle(),
    listStrategicChoices(projectId, { includeArchived: true }),
  ]);
  if (projectRes.error) throw projectRes.error;
  if (signalsRes.error) throw signalsRes.error;
  if (placementsRes.error) throw placementsRes.error;
  if (axesRes.error) throw axesRes.error;

  const signals = signalsRes.data;
  const signalById = new Map(signals.map((s) => [s.id, s]));
  const placementBySignal = new Map(placementsRes.data.map((p) => [p.signal_id, p]));
  const axisTitles = [axesRes.data?.x_signal_id, axesRes.data?.y_signal_id]
    .map((id) => (id ? signalById.get(id)?.title : undefined))
    .filter((t): t is string => !!t);

  let selectedForce: Record<string, unknown> | null = null;
  const selected = input.signalId ? signalById.get(input.signalId) : undefined;
  if (selected) {
    const [linksRes, checkRes] = await Promise.all([
      supabase.from("event_signal_links").select("event_id, side").eq("project_id", projectId).eq("signal_id", selected.id),
      supabase.from("force_checks").select("verdict, reason, checked_title, checked_pole_a, checked_pole_b").eq("project_id", projectId).eq("signal_id", selected.id).maybeSingle(),
    ]);
    if (linksRes.error) throw linksRes.error;
    if (checkRes.error) throw checkRes.error;
    const eventIds = linksRes.data.map((l) => l.event_id);
    const titleById = new Map<string, string>();
    if (eventIds.length > 0) {
      const { data: events, error } = await supabase.from("events").select("id, title").in("id", eventIds);
      if (error) throw error;
      for (const e of events) titleById.set(e.id, e.title);
    }
    const towards = (side: "a" | "b") => linksRes.data.filter((l) => l.side === side).map((l) => titleById.get(l.event_id)).filter((t): t is string => !!t);
    const check = checkRes.data;
    // Only a verdict formed against the force's CURRENT wording means anything.
    const freshCheck = check && check.checked_title === selected.title && check.checked_pole_a === (selected.pole_a ?? "") && check.checked_pole_b === (selected.pole_b ?? "");
    selectedForce = {
      id: selected.id,
      title: selected.title,
      body: selected.body,
      pole_a: selected.pole_a,
      pole_b: selected.pole_b,
      events_toward_a: towards("a"),
      events_toward_b: towards("b"),
      force_check: freshCheck ? { verdict: check.verdict, reason: check.reason } : null,
    };
  }

  const output = await runStructured({
    step: "matrix.chat",
    projectId,
    taskPrompt: MATRIX_CHAT_TASK_PROMPT,
    input: {
      question: input.question,
      focal_question: projectRes.data.refined_focal_question ?? projectRes.data.focal_question,
      horizon: projectRes.data.horizon,
      choices: choices.filter((c) => !c.archived).map((c) => c.title),
      forces: signals.map((s) => {
        const p = placementBySignal.get(s.id);
        const placed = !!p?.confirmed;
        return {
          id: s.id,
          title: s.title,
          pole_a: s.pole_a,
          pole_b: s.pole_b,
          placed,
          quadrant: placed ? p!.quadrant : null,
          impact: placed ? (p!.impact_answer === "completely" ? "a lot" : p!.impact_answer === "somewhat" ? "somewhat" : "hardly") : null,
          settled_pole: placed ? p!.settled_pole : null,
        };
      }),
      axes: axisTitles,
      selected_force: selectedForce,
    },
    schema: MatrixChatSchema,
    effort: "medium",
  });

  const cites = output.cites.filter((id) => signalById.has(id));

  let suggestedReframe: MatrixChatResult["suggestedReframe"];
  const r = output.suggested_force_reframe;
  const target = r ? signalById.get(r.signal_id) : undefined;
  // Same gate the force check applies to its own proposals: a reframe that breaks the shape
  // rules (direction verb, year, weak/duplicate ends) is worse than none, so it's dropped.
  if (r && target && !forceShapeProblem(r.title, r.pole_a, r.pole_b)) {
    suggestedReframe = {
      signalId: target.id,
      currentTitle: target.title,
      currentPoles: [target.pole_a ?? "", target.pole_b ?? ""],
      title: r.title.trim(),
      poleA: r.pole_a.trim(),
      poleB: r.pole_b.trim(),
      rationale: r.rationale,
    };
  }

  return { answer: output.answer, cites, suggestedReframe };
}
