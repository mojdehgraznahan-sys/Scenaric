"use server";

// "What are you missing?" on Signals (design/2027-01-01-signals-events-flow Phase 5).
//
// Once the team has signals, the AI looks for up to three signals they haven't considered:
//   - an area with no signal at all (Social, Technology, Economic, Ecological, Political), and
//   - a recent, real development found on the web that points to a signal they don't have.
// Results land as suggested signals in the same review as everything else ("Here's what could
// shape your future"), so their events are drafted and they're kept or removed the same way.
// Gap-based ones are labelled "Wider view", news-based ones "From research" with their link.
//
// It runs once by itself after the team keeps their first signals, then on request. The ai_runs
// log for this step is the record that it ran, so no new column is needed.
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { AIWebSearchError, ValidationError } from "@/lib/ai/errors";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";
import { FORCE_FRAMING_RULES } from "./force-writing-rules";
import { forceShapeProblem } from "@/lib/force-shape";
import { horizonLabel } from "@/lib/onboarding/config";
import { cleanQuestion, insertProposals, type ProposalInsert } from "@/lib/force-proposal-insert";

const STEP = "signals.whats_missing";
const STEEP = ["Social", "Technology", "Economic", "Ecological", "Political"] as const;
const MAX_SUGGESTIONS = 3;
// A manual re-check this soon after the last one would only repeat it.
const MIN_GAP_MS = 10 * 60 * 1000;

const MissingSchema = z.object({
  suggestions: z
    .array(
      z.object({
        kind: z.enum(["empty_area", "recent_news"]),
        title: z.string(),
        question: z.string(),
        pole_a: z.string(),
        pole_b: z.string(),
        category: z.enum(STEEP),
        reason: z.string(),
        citation_title: z.string().nullable(),
        citation_url: z.string().nullable(),
      })
    )
    .max(6),
});

const WHATS_MISSING_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Find up to ${MAX_SUGGESTIONS} forces this team has NOT considered that could shape the answer to
their focal question by the horizon — the blind spots a seasoned outsider would point out.

Input: { today, focal_question, industry, company, horizon,
  existing: [{ title, category }] /* forces they already have or are reviewing */,
  empty_areas: string[] /* areas with no force at all */ }

Two kinds — set \`kind\` accordingly:
1. "empty_area": a force in one of empty_areas that genuinely bears on THIS decision. Cover the
   empty areas first, most decision-relevant first. Skip an area if nothing in it really matters
   here; never pad.
2. "recent_news": use web search to find a real, recent development (the last year or so) that
   points to a force they don't have. citation_title and citation_url must be the real page you
   found; never invented. If nothing real turns up, return none of this kind.
An "empty_area" force may also carry a citation if you found one; otherwise both are null.

${FORCE_FRAMING_RULES}

- question: the same force as ONE plain question a CEO would ask, whose two answers are pole_a
  and pole_b. 15 words or fewer, ends with "?", no jargon, no year, not leaning either way.
- reason: one plain sentence a newcomer understands, on why THEY might be missing it, e.g.
  "Nothing on regulation yet, and a new data law would change how you sell." Never a raw id.
- Never repeat or reword anything in existing (compare meaning, not wording).
- Never mention a methodology or book.

Output: { suggestions: [{ kind, title, question, pole_a, pole_b, category, reason, citation_title,
  citation_url }] }`;

export interface WhatsMissingResult {
  created: number;
  /** Set when an automatic run was skipped because it already ran for this project. */
  skipped?: "already_ran";
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");

function isHttpUrl(u: string | null): u is string {
  if (!u) return false;
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function findWhatsMissing(projectId: string, opts: { auto?: boolean } = {}): Promise<WhatsMissingResult> {
  const supabase = createClient();

  const { data: lastRun, error: lastRunError } = await supabase
    .from("ai_runs")
    .select("created_at")
    .eq("project_id", projectId)
    .eq("step", STEP)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastRunError) throw lastRunError;
  if (opts.auto && lastRun) return { created: 0, skipped: "already_ran" };
  if (!opts.auto && lastRun && Date.now() - new Date(lastRun.created_at).getTime() < MIN_GAP_MS) {
    throw new ValidationError("You checked a few minutes ago. Keep or remove those suggestions first, then check again.");
  }

  const [projectRes, signalsRes, pendingRes] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon, industry, company").eq("id", projectId).single(),
    supabase.from("signals").select("title, category").eq("project_id", projectId),
    supabase.from("force_proposals").select("title, category").eq("project_id", projectId).eq("status", "proposed").eq("kind", "new_force"),
  ]);
  if (projectRes.error) throw projectRes.error;
  if (signalsRes.error) throw signalsRes.error;
  if (pendingRes.error) throw pendingRes.error;
  if (signalsRes.data.length === 0) throw new ValidationError("Keep a few signals first. Then the AI can look for what's missing.");

  const existing = [...signalsRes.data, ...pendingRes.data];
  const covered = new Set(existing.map((e) => e.category).filter(Boolean));
  const emptyAreas = STEEP.filter((c) => !covered.has(c));
  const project = projectRes.data;

  let output: z.infer<typeof MissingSchema>;
  try {
    output = await runStructured({
      step: STEP,
      projectId,
      taskPrompt: WHATS_MISSING_TASK_PROMPT,
      input: {
        // The date keeps a check on a later day from reusing an earlier day's answer.
        today: new Date().toISOString().slice(0, 10),
        focal_question: project.refined_focal_question ?? project.focal_question,
        industry: project.industry,
        company: project.company,
        horizon: horizonLabel(project.horizon),
        existing: existing.map((e) => ({ title: e.title, category: e.category })),
        empty_areas: emptyAreas,
      },
      schema: MissingSchema,
      effort: "medium",
      webSearch: { maxUses: 4 },
      maxTokens: 4000,
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) throw new AIWebSearchError(err);
    throw err;
  }

  // Well-shaped, new, and news-based ones only with a real link.
  const seen = new Set(existing.map((e) => norm(e.title)));
  const kept = output.suggestions
    .map((s) => ({ ...s, title: s.title.trim(), pole_a: s.pole_a.trim(), pole_b: s.pole_b.trim(), citation_url: isHttpUrl(s.citation_url) ? s.citation_url.trim() : null }))
    .filter((s) => {
      if (forceShapeProblem(s.title, s.pole_a, s.pole_b)) return false;
      if (s.kind === "recent_news" && !s.citation_url) return false;
      const key = norm(s.title);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SUGGESTIONS);
  if (kept.length === 0) return { created: 0 };

  const batchId = crypto.randomUUID();
  const rows: ProposalInsert[] = kept.map((s) => ({
    project_id: projectId,
    kind: "new_force" as const,
    title: s.title,
    question: cleanQuestion(s.question),
    category: s.category,
    pole_a: s.pole_a,
    pole_b: s.pole_b,
    member_links: [],
    rationale: s.reason,
    batch_id: batchId,
    grounded_insight_ids: [],
    // A recent development is research; an empty area is the AI's wider view. Either may link.
    source: s.kind === "recent_news" ? "research" : "wider_view",
    wider_view: s.kind !== "recent_news",
    ...(s.citation_url ? { citation_title: s.citation_title?.trim() || new URL(s.citation_url).hostname.replace(/^www\./, ""), citation_url: s.citation_url } : {}),
  }));
  const saved = await insertProposals(supabase, rows);
  revalidatePath("/signals");
  return { created: saved.length };
}
