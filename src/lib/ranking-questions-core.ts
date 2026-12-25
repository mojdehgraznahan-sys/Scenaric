// Matrix Phase 4 — draft the two ranking questions in ONE force's own terms (design/
// parked_work_2026-12-23/README.md §3). Plain module taking its Supabase client as an argument,
// same split as force-qualify-core.ts and choices/draft-core.ts: actions/ai-ranking-questions.ts
// is "use server", and an exported action must never accept "use the admin client".
//
// What it may change is wording only. Q1 still asks which of the team's choices the force would
// change; Q2 still asks which end is more likely by the horizon. The answers flow into
// place_force_v3 exactly as the generic wording's do, so a drafted question can never move a dot.
//
// Cost control: cached in ranking_questions (0059) against the wording and active-choice list
// it was drafted from — one call per force per real edit. No call at all when the ends are
// weak (MXAssess shows the pole editor instead) or the project has no active choices (Q1 would
// have nothing to ask about). A draft that fails rankingQuestionsProblem is retried once with
// the reason, then dropped: the generic wording is always correct, a bad question is worse.
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_UNCERTAINTY_CARTOGRAPHER } from "@/lib/ai/personas";
import { arePolesWeak } from "@/lib/poles";
import { isRankingQuestionsStale, rankingQuestionsProblem, MAX_QUESTION_LENGTH, type RankingQuestions } from "@/lib/ranking-questions";
import type { Database } from "@/lib/supabase/types";

type Client = SupabaseClient<Database>;
type Row = Database["public"]["Tables"]["ranking_questions"]["Row"];

export function toRankingQuestions(row: Row): RankingQuestions {
  return {
    q1: row.q1,
    q2: row.q2,
    checkedTitle: row.checked_title,
    checkedPoleA: row.checked_pole_a,
    checkedPoleB: row.checked_pole_b,
    checkedChoices: row.checked_choices,
  };
}

const QuestionsSchema = z.object({ q1: z.string(), q2: z.string() });

const RANKING_QUESTIONS_TASK_PROMPT = `${PERSONA_UNCERTAINTY_CARTOGRAPHER}

Task: Reword the Matrix's two ranking questions so they speak in
THIS force's own terms. The team answers them to place the force; you are only making them
easier to answer, never changing what they ask.

Q1 always asks: if this force swung hard either way, which of the team's strategic choices would
they make differently? (They answer by ticking choices from a list shown under the question.)
Q2 always asks: betting today, which of the force's two ends is more likely by the horizon?
(They answer on a scale from "sure it's end A" to "sure it's end B".)

Input: { horizon: string, force: { title, pole_a, pole_b },
  events_toward_a: string[], events_toward_b: string[] /* evidence already linked per end */,
  choices: string[] /* the team's active strategic choices */ }

Rules:
- Q1 names what would swing (in the force's own words). Do not list the choices in it — they are
  shown as tick boxes right underneath. Do not hint which choices matter.
- Q2 names BOTH ends, recognisably (reuse their key words), and the horizon. Neutral: never lean
  toward either end, never cite one end's events without the other's.
- Each is ONE plain question, at most ${MAX_QUESTION_LENGTH} characters, ending in "?".
- Never assign a quadrant, rank, impact level or likelihood. Never invent facts.

Output schema: { q1: string, q2: string }`;

/**
 * The force's questions, drafting them when missing or stale. Null means "use the generic
 * wording" — weak ends, no active choices, or a draft that failed validation twice.
 */
export async function draftRankingQuestionsWith(supabase: Client, projectId: string, signalId: string): Promise<RankingQuestions | null> {
  const [signalRes, cachedRes, choicesRes, projectRes] = await Promise.all([
    supabase.from("signals").select("title, pole_a, pole_b").eq("id", signalId).eq("project_id", projectId).maybeSingle(),
    supabase.from("ranking_questions").select("*").eq("project_id", projectId).eq("signal_id", signalId).maybeSingle(),
    supabase.from("strategic_choices").select("title").eq("project_id", projectId).is("archived_at", null).order("position"),
    supabase.from("projects").select("horizon").eq("id", projectId).single(),
  ]);
  if (signalRes.error) throw signalRes.error;
  if (cachedRes.error) throw cachedRes.error;
  if (choicesRes.error) throw choicesRes.error;
  if (projectRes.error) throw projectRes.error;
  const signal = signalRes.data;
  if (!signal) return null;

  const title = signal.title;
  const poleA = signal.pole_a ?? "";
  const poleB = signal.pole_b ?? "";
  const choices = choicesRes.data.map((c) => c.title);

  if (cachedRes.data) {
    const cached = toRankingQuestions(cachedRes.data);
    if (!isRankingQuestionsStale(cached, title, poleA, poleB, choices)) return cached;
  }
  if (arePolesWeak(title, [poleA, poleB]) || choices.length === 0) return null;

  const { data: links, error: linksError } = await supabase
    .from("event_signal_links")
    .select("event_id, side")
    .eq("project_id", projectId)
    .eq("signal_id", signalId);
  if (linksError) throw linksError;
  const eventIds = links.map((l) => l.event_id);
  const titleById = new Map<string, string>();
  if (eventIds.length > 0) {
    const { data: events, error: eventsError } = await supabase.from("events").select("id, title").in("id", eventIds);
    if (eventsError) throw eventsError;
    for (const e of events) titleById.set(e.id, e.title);
  }
  const towards = (side: "a" | "b") =>
    links
      .filter((l) => l.side === side)
      .map((l) => titleById.get(l.event_id))
      .filter((t): t is string => !!t);

  const input = {
    horizon: projectRes.data.horizon,
    force: { title, pole_a: poleA, pole_b: poleB },
    events_toward_a: towards("a"),
    events_toward_b: towards("b"),
    choices,
  };

  let draft = await runStructured({
    step: "matrix.ranking_questions",
    projectId,
    taskPrompt: RANKING_QUESTIONS_TASK_PROMPT,
    input,
    schema: QuestionsSchema,
    effort: "low",
  });
  let problem = rankingQuestionsProblem(draft.q1, draft.q2, poleA, poleB);
  if (problem) {
    draft = await runStructured({
      step: "matrix.ranking_questions",
      projectId,
      taskPrompt: `${RANKING_QUESTIONS_TASK_PROMPT}\n\nYour previous draft was rejected: ${problem} Fix that and return both questions again.`,
      input,
      schema: QuestionsSchema,
      effort: "low",
    });
    problem = rankingQuestionsProblem(draft.q1, draft.q2, poleA, poleB);
  }
  if (problem) return null;

  const { data, error } = await supabase
    .from("ranking_questions")
    .upsert(
      {
        project_id: projectId,
        signal_id: signalId,
        q1: draft.q1.trim(),
        q2: draft.q2.trim(),
        checked_title: title,
        checked_pole_a: poleA,
        checked_pole_b: poleB,
        checked_choices: choices,
        drafted_at: new Date().toISOString(),
      },
      { onConflict: "project_id,signal_id" }
    )
    .select("*")
    .single();
  if (error) throw error;
  return toRankingQuestions(data);
}
