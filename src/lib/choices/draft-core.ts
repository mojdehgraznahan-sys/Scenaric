// Matrix v3 choice drafting, as a plain (non-"use server") module that takes its Supabase
// client as an argument.
//
// Why it isn't just part of actions/ai-choices.ts: that file is a "use server" module, so every
// export is callable from the browser. The one-off backfill (actions/choices-backfill.ts) has to
// draft choices for projects across every org, which needs the service-role client — and an
// exported server action that accepts "use the admin client" as an argument would hand any
// browser an RLS bypass. Keeping the core here, with the client injected by the caller, lets the
// user-facing action stay RLS-scoped while the admin backfill passes its own client. Same
// reasoning as matrix-mapping.ts's header: plain shared logic lives outside the "use server"
// file that uses it.
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_DECISION_CLARIFIER } from "@/lib/ai/personas";
import { decisionFraming } from "@/lib/onboarding/prompt-context";
import type { Database } from "@/lib/supabase/types";

type Client = SupabaseClient<Database>;

export const CHOICE_COUNT = 6;
const TITLE_MAX = 80;
const DETAIL_MAX = 120;
const INSIGHT_LIMIT = 20;
// Postgres unique_violation — the concurrent-draft guard described below.
const UNIQUE_VIOLATION = "23505";

// The handoff's own instruction: a choice is a fork the team has to pick a side of, so its
// title opens with one of these. Enforced here (not just asked for in the prompt) because it's
// the difference between "Which markets to enter" and the goal-shaped "Grow in Asia".
const FORK_OPENERS = ["which", "how", "what", "who", "where", "whether"];

export interface StrategicChoice {
  id: string;
  title: string;
  detail: string | null;
  position: number;
  source: "ai" | "user";
  archived: boolean;
}

const ChoiceOutputSchema = z.object({
  choices: z.array(z.object({ title: z.string(), detail: z.string() })),
});

const DRAFT_CHOICES_TASK_PROMPT = `${PERSONA_DECISION_CLARIFIER}

Task: You help a leadership team that knows its question but not yet its
decisions. From their focal question, company profile and horizon, list
the ${CHOICE_COUNT} strategic choices this team will have to make to answer the
question.

Input: { focal_question, company, industry, horizon, decision_framing,
         knowledge_base_insights: [{text, category}] }

Hard requirements (an output that breaks any of these is rejected):
1. Exactly ${CHOICE_COUNT} choices, no duplicates and no two that are the same fork
   worded differently.
2. Each is a FORK with 2-3 real options the team must pick between — never
   a goal, an aspiration, or an action already decided on. "Which markets
   to enter first" is a fork; "Grow in Southeast Asia" is a goal.
3. Each title is at most 6 words, at most ${TITLE_MAX} characters, and starts with
   one of: Which, How, What, Who, Where, Whether.
4. Each detail names the actual options, at most ${DETAIL_MAX} characters —
   e.g. "Indonesia, Vietnam or Thailand", "Build, buy or partner".
5. Cover different kinds of choice across the set: where to play, how to
   enter (build/buy/partner), what to offer, who to serve, pace and size
   of commitment, operations/supply. Do not return six variations of one
   kind.
6. Ground them in this team's own question and profile. Where a knowledge
   base insight points at a real fork they face, prefer it over a generic
   one. Never name a market, technology or competitor that appears
   nowhere in the input.

Output schema:
{ choices: [{ title: string, detail: string }] }`;

function validateChoice(c: { title: string; detail: string }): boolean {
  const title = c.title.trim();
  const detail = c.detail.trim();
  if (title.length < 3 || title.length > TITLE_MAX) return false;
  if (detail.length > DETAIL_MAX) return false;
  const firstWord = title.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  return FORK_OPENERS.includes(firstWord);
}

function validateSet(choices: { title: string; detail: string }[]): boolean {
  if (choices.length !== CHOICE_COUNT) return false;
  if (!choices.every(validateChoice)) return false;
  const titles = new Set(choices.map((c) => c.title.trim().toLowerCase()));
  return titles.size === CHOICE_COUNT;
}

export async function listChoicesWith(supabase: Client, projectId: string, includeArchived = false): Promise<StrategicChoice[]> {
  let query = supabase.from("strategic_choices").select("id, title, detail, position, source, archived_at").eq("project_id", projectId);
  if (!includeArchived) query = query.is("archived_at", null);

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
 * Drafts the project's strategic choices, once. Returns the project's existing active choices
 * untouched if it already has any — this runs on every first Matrix open, so "already drafted"
 * is the common path, not an error. Never overwrites a row the user added or edited.
 *
 * Idempotency under concurrency is NOT an advisory lock (PostgREST gives no transaction to take
 * one in). The six rows go in as ONE insert, and strategic_choices_one_ai_row_per_position
 * (0054) makes a second concurrent insert of the same positions fail with 23505 — caught here
 * and turned into "read back what the winner wrote". Two tabs opening at once therefore end
 * with 6 choices, never 12.
 */
export async function draftChoicesWith(supabase: Client, projectId: string): Promise<StrategicChoice[]> {
  const existing = await listChoicesWith(supabase, projectId);
  if (existing.length > 0) return existing;

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("name, focal_question, refined_focal_question, horizon, industry")
    .eq("id", projectId)
    .single();
  if (projectError) throw projectError;

  // The handoff's "top 20 Knowledge Base chunks" has no literal analogue here: this project's
  // KB is sources.extracted_text plus the distilled `insights` rows extracted from them
  // (0001_schema.sql). Insights are the right input — short, categorized, already grounded in a
  // named source.
  const { data: insightRows, error: insightsError } = await supabase
    .from("insights")
    .select("text, category")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(INSIGHT_LIMIT);
  if (insightsError) throw insightsError;

  const { data: answers, error: answersError } = await supabase
    .from("onboarding_answers")
    .select("company_name, decision_5to10yr, owner_and_deadline, if_wrong_breaks")
    .eq("project_id", projectId)
    .maybeSingle();
  if (answersError) throw answersError;

  const input = {
    focal_question: project.refined_focal_question ?? project.focal_question,
    company: answers?.company_name ?? project.name,
    industry: project.industry,
    horizon: project.horizon,
    decision_framing: decisionFraming(
      answers
        ? {
            companyName: answers.company_name,
            awake: null,
            decision: answers.decision_5to10yr,
            owner: answers.owner_and_deadline,
            stakes: answers.if_wrong_breaks,
            o1: null,
            o2: null,
            o3: null,
            good: null,
            bad: null,
            turns: null,
            given: null,
            open: null,
            actors: null,
          }
        : null
    ),
    knowledge_base_insights: insightRows.map((i) => ({ text: i.text, category: i.category })),
  };

  const generate = async (retryNote?: string) =>
    runStructured({
      step: "matrix.draft_choices",
      projectId,
      taskPrompt: retryNote ? `${DRAFT_CHOICES_TASK_PROMPT}\n\n${retryNote}` : DRAFT_CHOICES_TASK_PROMPT,
      input,
      schema: ChoiceOutputSchema,
      effort: "medium",
      thinking: false,
    });

  let output = await generate();
  if (!validateSet(output.choices)) {
    // "Retry once on a failure" (Prompt 3). One more attempt, then give up rather than
    // persisting a half-valid list the user would have to clean up by hand.
    output = await generate(
      `Your previous attempt broke a hard requirement. Return exactly ${CHOICE_COUNT} distinct forks, each titled with at most 6 words starting with Which/How/What/Who/Where/Whether, each detail naming the real options.`
    );
    if (!validateSet(output.choices)) return [];
  }

  const { data: inserted, error: insertError } = await supabase
    .from("strategic_choices")
    .insert(
      output.choices.map((c, i) => ({
        project_id: projectId,
        title: c.title.trim(),
        detail: c.detail.trim() || null,
        position: i,
        source: "ai" as const,
      }))
    )
    .select("id, title, detail, position, source, archived_at");

  if (insertError) {
    // Another tab won the race — its six rows are the project's choices now, so read them back
    // rather than failing the Matrix's first paint.
    if (insertError.code === UNIQUE_VIOLATION) return listChoicesWith(supabase, projectId);
    throw insertError;
  }

  return inserted.map((c) => ({ id: c.id, title: c.title, detail: c.detail, position: c.position, source: c.source, archived: false }));
}
