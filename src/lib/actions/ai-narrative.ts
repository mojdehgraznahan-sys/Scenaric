"use server";

// Onboarding v3 "generate-narrative" (design/handoff/2026-12-25, Prompt 6): turns the user's
// onboarding answers into an editable narrative of their uncertainties and focal question.
//
// Closed-book (SCHWARTZ_METHODOLOGY_SKILL.md Step 1): it reads the answers, the project basics and
// whatever industry findings the user already chose to run — it never calls webSearch itself.
// The model's JSON is validated (narrativeProblem); a failure is retried once with the reason,
// and a second failure falls back to the deterministic templateNarrative, saved with
// source 'template' so the UI can say the AI couldn't be reached.
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { ValidationError } from "@/lib/ai/errors";
import { getOnboardingAnswers } from "./projects";
import { horizonLabel, horizonYears, narrativeProblem, templateNarrative, type Answers } from "@/lib/onboarding/config";
import { pickSections, readNarrative, writeNarrative, type StoredNarrative } from "@/lib/onboarding/narrative-store";

const NarrativeSchema = z.object({
  situation: z.string(),
  worry: z.string(),
  uncertainties: z.string(),
  motion: z.string(),
  hope: z.string(),
  focal: z.string(),
});

// The prototype's v3AiNarrative prompt (v3-onboarding.jsx), as the task. It names the method for
// the model's benefit only — nothing here is shown on screen.
const NARRATIVE_TASK_PROMPT = `You are a scenario planner using Peter Schwartz's method. From this
interview, write a short, plain-English narrative of the uncertainties this team faces and the focal
question for their scenarios. No hype, no jargon, second person ("you").

Input: { company, industry, horizon_label, horizon_end_year, answers: { awake, decision, owner,
  uncert, o1, know, given, actors, good, bad } /* any may be empty */, industry_research: string[],
  instruction: string | null /* the user's own request for this rewrite, if any */ }

Rules:
- Use only what's in the input. Never invent facts about the company or its market.
- If instruction is given, follow it as long as it doesn't break the rules below.
- Write the user's own uncertainties in their terms; don't add new ones.

Output (all strings):
{ "situation": "2-3 sentences",
  "worry": "1-2 sentences",
  "uncertainties": "3-5 lines separated by \\n, each one uncertainty",
  "motion": "1-2 sentences on what is already in motion",
  "hope": "1 sentence on the ending they want",
  "focal": "one focal question, starting with How or What, naming the horizon, 15-220 characters" }`;

export interface GenerateNarrativeResult {
  narrative: StoredNarrative;
  /** True when the model failed twice and the narrative was written from the answers alone. */
  fromTemplate: boolean;
}

export async function generateNarrative(projectId: string, instruction?: string | null): Promise<GenerateNarrativeResult> {
  const supabase = createClient();
  const ask = (instruction ?? "").trim().slice(0, 500) || null;

  const [{ data: project, error: projectError }, answersRow, { data: findings, error: findingsError }, current] = await Promise.all([
    supabase.from("projects").select("company, industry, horizon").eq("id", projectId).single(),
    getOnboardingAnswers(projectId),
    supabase.from("research_findings").select("text").eq("project_id", projectId).order("created_at", { ascending: false }).limit(6),
    readNarrative(supabase, projectId),
  ]);
  if (projectError) throw projectError;
  if (findingsError) throw findingsError;
  if (!project.industry) throw new ValidationError("Choose an industry first. The story depends on it.");
  if (!answersRow?.decision?.trim()) throw new ValidationError("Answer \"Which decision does that worry keep coming back to?\" first.");

  const answers: Answers = {
    awake: answersRow.awake ?? "",
    decision: answersRow.decision ?? "",
    owner: answersRow.owner ?? "",
    uncert: answersRow.uncert ?? "",
    o1: answersRow.o1 ?? "",
    know: answersRow.know ?? "",
    given: answersRow.given ?? "",
    actors: answersRow.actors ?? "",
    good: answersRow.good ?? "",
    bad: answersRow.bad ?? "",
  };
  const company = project.company ?? answersRow.companyName ?? null;
  const researchTexts = (findings ?? []).map((f) => f.text);

  const input = {
    company: company ?? "the company",
    industry: project.industry,
    horizon_label: horizonLabel(project.horizon),
    horizon_end_year: horizonYears(project.horizon).end,
    answers,
    industry_research: researchTexts,
    instruction: ask,
  };

  let sections: ReturnType<typeof pickSections> | null = null;
  let retryNote = "";
  for (let attempt = 0; attempt < 2 && !sections; attempt++) {
    try {
      const out = await runStructured({
        step: "onboarding.narrative",
        projectId,
        taskPrompt: retryNote ? `${NARRATIVE_TASK_PROMPT}\n\nYour previous answer was rejected: ${retryNote} Fix that and answer again.` : NARRATIVE_TASK_PROMPT,
        input,
        schema: NarrativeSchema,
        effort: "low",
      });
      const problem = narrativeProblem(out);
      if (problem) retryNote = problem;
      else sections = pickSections({ ...out, focal: out.focal.trim() });
    } catch (err) {
      console.error("[narrative] generation attempt failed", err);
      retryNote = "The response could not be read as the requested JSON.";
    }
  }

  const fromTemplate = !sections;
  const final = sections ?? templateNarrative({ answers, company, industry: project.industry, horizon: project.horizon, researchTexts });

  // Snapshot what's being replaced, so "Undo regenerate" can bring it back (narrative.ts).
  if (current) {
    const { error: snapError } = await supabase.from("project_narrative_versions").insert({ project_id: projectId, sections: current.sections, reason: "autosave" });
    if (snapError) throw snapError;
  }

  const narrative = await writeNarrative(supabase, projectId, final, {
    edited: false,
    source: fromTemplate ? "template" : "ai",
    reason: current ? "regenerated" : "generated",
  });
  return { narrative, fromTemplate };
}
