"use server";

// Matrix Phase 4 — the server-action face of lib/ranking-questions-core.ts, on the RLS-scoped
// client. See that file's header for why the client is never a parameter here.
import { createClient } from "@/lib/supabase/server";
import { draftRankingQuestionsWith, toRankingQuestions } from "@/lib/ranking-questions-core";
import type { RankingQuestions } from "@/lib/ranking-questions";

export async function draftRankingQuestions(projectId: string, signalId: string): Promise<RankingQuestions | null> {
  return draftRankingQuestionsWith(createClient(), projectId, signalId);
}

// Every cached pair for the project, keyed by signal id — staleness is judged by the caller
// against the force's current wording and choices (isRankingQuestionsStale).
export async function listRankingQuestions(projectId: string): Promise<Record<string, RankingQuestions>> {
  const { data, error } = await createClient().from("ranking_questions").select("*").eq("project_id", projectId);
  if (error) {
    // Table not created yet (0059 not applied on this database): the Matrix must still load, with
    // generic wording everywhere. 42P01 = Postgres undefined_table; PGRST205 = PostgREST's
    // "table not in schema cache".
    if (error.code === "42P01" || error.code === "PGRST205") {
      console.warn("[ranking-questions] table missing — apply 0059_ranking_questions.sql");
      return {};
    }
    throw error;
  }
  return Object.fromEntries(data.map((r) => [r.signal_id, toRankingQuestions(r)]));
}
