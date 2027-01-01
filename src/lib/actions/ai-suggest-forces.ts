"use server";

// "Suggest forces" (onboarding v3, Stage 4): driving forces drawn from the team's own story, their
// Knowledge Base and their latest industry research together, plus at most two "wider view"
// forces the team didn't mention. Research findings are read straight from the last finished
// run (research-context.ts), each with its source link, so onboarding's research counts without
// the user confirming each finding first (design/2027-01-01-signals-events-flow, Phase 2).
// Called by onboarding's "Draft my driving forces" and by Signals' "✦ Suggest forces".
//
// No webSearch of its own: research findings come in as input. Everything lands in force_proposals for the user to create or
// dismiss on Signals; nothing becomes a signal here, and nothing is ever ranked or placed (Step 4
// stays the team's judgment). "Wider view" forces are the one creative allowance
// (SCHWARTZ_METHODOLOGY_SKILL.md, "Creative suggestions"): always labelled, always with a why.
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";
import { FORCE_FRAMING_RULES } from "./force-writing-rules";
import { forceShapeProblem } from "@/lib/force-shape";
import { getOnboardingAnswers } from "./projects";
import { getNarrative } from "./narrative";
import { horizonLabel } from "@/lib/onboarding/config";
import { loadLatestResearchFindings, researchCitationTitle, waitForRunningResearch } from "@/lib/research-context";

const STEEP = ["Social", "Technology", "Economic", "Ecological", "Political"] as const;
const MAX_FORCES = 8;
const MAX_WIDER_VIEW = 2;
const INSIGHT_LIMIT = 60;

const SuggestSchema = z.object({
  forces: z
    .array(
      z.object({
        title: z.string(),
        question: z.string(),
        pole_a: z.string(),
        pole_b: z.string(),
        category: z.enum(STEEP),
        basis: z.enum(["story", "knowledge_base", "research", "wider_view"]),
        from_insight_ids: z.array(z.string()),
        from_research_ids: z.array(z.string()),
        rationale: z.string(),
      })
    )
    .max(12),
});

const SUGGEST_FORCES_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Suggest the driving forces this team should map: forward-looking
variables that matter to their decision and could still go two different ways by the horizon.
The team will review each one; they rank forces themselves, so never judge importance or
likelihood.

Input: { focal_question, horizon, industry, company,
  answers: { awake, decision, owner, uncert, o1, know, given, actors, good, bad },
  story: { worry, uncertainties, motion, hope } | null /* their edited narrative */,
  insights: [{ id, category, text }] /* from their Knowledge Base */,
  research: [{ id, category, text }] /* recent industry developments found on the web, each with a source */,
  existing_forces: string[] /* titles already on their Signals page or awaiting review */ }

Four kinds of suggestion — set \`basis\` accordingly:
1. "story": a force named or clearly implied by the team's own answers or story (their
   uncertainties first). from_insight_ids may also list insights that support it.
2. "knowledge_base": a force the insights point to that the story doesn't cover.
   from_insight_ids must list at least one real insight id.
3. "research": a force one or more research findings point to that the story and insights don't
   cover. from_research_ids must list at least one real research id. A research finding is a
   single development (an event); the force is the variable behind it that could still go
   either way, never the development itself.
4. "wider_view": AT MOST ${MAX_WIDER_VIEW}. A force the team did NOT mention and no insight covers,
   but that plausibly bears on this decision in this industry over this horizon — something a
   seasoned outsider would raise. rationale must say, in one sentence, why it matters to THEIR
   decision. from_insight_ids and from_research_ids are empty.
Any other basis may also list supporting ids in from_insight_ids / from_research_ids.

${FORCE_FRAMING_RULES}

- question: the same force as ONE plain question a CEO would ask, whose two answers are pole_a
  and pole_b, e.g. "Will customers pay more for speed, or less?". 15 words or fewer, ends with
  "?", no jargon, no year. It must not lean toward either answer.

Rules:
- ${MAX_FORCES} forces at most in total, most decision-relevant first. Prefer the team's own
  uncertainties.
- Never duplicate an existing force or each other (compare meaning, not wording).
- rationale: one plain sentence on where the force comes from (quote the answer, insight or
  research finding briefly) — never a raw id.
- Never mention a methodology or book.

Output: { forces: [{ title, question, pole_a, pole_b, category, basis, from_insight_ids, from_research_ids,
  rationale }] }`;

export interface SuggestForcesResult {
  created: number;
  fromStory: number;
  fromKnowledgeBase: number;
  fromResearch: number;
  widerView: number;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");

export async function suggestForces(projectId: string): Promise<SuggestForcesResult> {
  const supabase = createClient();

  // Onboarding starts industry research in the background; give a run that's nearly done a
  // moment to finish so these suggestions can use it.
  await waitForRunningResearch(supabase, projectId);

  const [projectRes, answers, narrative, insightsRes, signalsRes, pendingRes, research] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon, industry, company").eq("id", projectId).single(),
    getOnboardingAnswers(projectId),
    getNarrative(projectId),
    supabase.from("insights").select("id, category, text").eq("project_id", projectId).order("created_at", { ascending: false }).limit(INSIGHT_LIMIT),
    supabase.from("signals").select("title").eq("project_id", projectId),
    supabase.from("force_proposals").select("title").eq("project_id", projectId).eq("status", "proposed"),
    loadLatestResearchFindings(supabase, projectId).catch((err) => {
      console.error("[suggest-forces] couldn't read research findings", err);
      return [];
    }),
  ]);
  if (projectRes.error) throw projectRes.error;
  if (insightsRes.error) throw insightsRes.error;
  if (signalsRes.error) throw signalsRes.error;
  if (pendingRes.error) throw pendingRes.error;
  const project = projectRes.data;

  const existing = [...signalsRes.data.map((s) => s.title), ...pendingRes.data.map((p) => p.title)];
  const insightIds = new Set(insightsRes.data.map((i) => i.id));
  const findingById = new Map(research.map((f) => [f.id, f]));

  const input = {
    focal_question: project.refined_focal_question ?? project.focal_question,
    horizon: horizonLabel(project.horizon),
    industry: project.industry,
    company: project.company ?? answers?.companyName ?? null,
    answers: {
      awake: answers?.awake ?? null,
      decision: answers?.decision ?? null,
      owner: answers?.owner ?? null,
      uncert: answers?.uncert ?? answers?.open ?? null,
      o1: answers?.o1 ?? null,
      know: answers?.know ?? null,
      given: answers?.given ?? null,
      actors: answers?.actors ?? null,
      good: answers?.good ?? null,
      bad: answers?.bad ?? null,
    },
    story: narrative
      ? { worry: narrative.sections.worry, uncertainties: narrative.sections.uncertainties, motion: narrative.sections.motion, hope: narrative.sections.hope }
      : null,
    insights: insightsRes.data.map((i) => ({ id: i.id, category: i.category, text: i.text })),
    research: research.map((f) => ({ id: f.id, category: f.category, text: f.text })),
    existing_forces: existing,
  };

  const output = await runStructured({
    step: "signals.suggest_forces",
    projectId,
    taskPrompt: SUGGEST_FORCES_TASK_PROMPT,
    input,
    schema: SuggestSchema,
    effort: "medium",
    maxTokens: 6000,
  });

  // Keep only well-shaped, non-duplicate forces; cap wider-view and the total server-side.
  const seen = new Set(existing.map(norm));
  let widerView = 0;
  const kept = output.forces
    .map((f) => ({ ...f, title: f.title.trim(), pole_a: f.pole_a.trim(), pole_b: f.pole_b.trim(), from_insight_ids: f.from_insight_ids.filter((id) => insightIds.has(id)), from_research_ids: f.from_research_ids.filter((id) => findingById.has(id)) }))
    .filter((f) => {
      if (forceShapeProblem(f.title, f.pole_a, f.pole_b)) return false;
      if (f.basis === "knowledge_base" && f.from_insight_ids.length === 0) return false;
      if (f.basis === "research" && f.from_research_ids.length === 0) return false;
      if (f.basis === "wider_view") {
        if (widerView >= MAX_WIDER_VIEW) return false;
        widerView++;
      }
      const key = norm(f.title);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_FORCES);

  if (kept.length === 0) {
    await stampForcesSuggested(supabase, projectId);
    return { created: 0, fromStory: 0, fromKnowledgeBase: 0, fromResearch: 0, widerView: 0 };
  }

  const batchId = crypto.randomUUID();
  const rows: ProposalInsert[] = kept.map((f) => {
    // The first research finding it rests on is the one the card links to.
    const finding = f.basis === "wider_view" ? undefined : findingById.get(f.from_research_ids[0]);
    return {
      project_id: projectId,
      kind: "new_force" as const,
      title: f.title,
      question: cleanQuestion(f.question),
      category: f.category,
      pole_a: f.pole_a,
      pole_b: f.pole_b,
      member_links: [],
      rationale: f.rationale,
      batch_id: batchId,
      // A wider-view force never carries insights: it's by definition not from the team's sources.
      grounded_insight_ids: f.basis === "wider_view" ? [] : f.from_insight_ids,
      source: f.basis,
      wider_view: f.basis === "wider_view",
      ...(finding ? { citation_title: researchCitationTitle(finding), citation_url: finding.sourceUrl } : {}),
    };
  });
  const saved = await insertProposals(supabase, rows);

  await stampForcesSuggested(supabase, projectId);
  revalidatePath("/signals");
  const count = (b: string) => saved.filter((r) => r.source === b).length;
  return { created: saved.length, fromStory: count("story"), fromKnowledgeBase: count("knowledge_base"), fromResearch: count("research"), widerView: count("wider_view") };
}

type ProposalInsert = Database["public"]["Tables"]["force_proposals"]["Insert"];

// Until migration 0079 runs, force_proposals has no citation columns and rejects source
// 'research'. Then the research-based suggestions are left out and the rest are saved, so
// suggesting never breaks on a database that's one migration behind.
// Until the migrations run, force_proposals is missing columns: 0080 adds `question`, 0079 adds
// the citation columns and the 'research' source. Each retry drops what the database can't take
// yet (research-based suggestions need 0079), so suggesting never breaks on a database that's a
// migration or two behind.
async function insertProposals(supabase: ReturnType<typeof createClient>, rows: ProposalInsert[]): Promise<ProposalInsert[]> {
  const attempts: ((r: ProposalInsert[]) => ProposalInsert[])[] = [
    (r) => r,
    (r) => r.map((row) => without(row, ["question"])),
    (r) => r.filter((row) => row.source !== "research").map((row) => without(row, ["question", "citation_title", "citation_url"])),
  ];
  let lastError: unknown = null;
  for (const shape of attempts) {
    const batch = shape(rows);
    if (batch.length === 0) return [];
    const { error } = await supabase.from("force_proposals").insert(batch);
    if (!error) {
      if (lastError) console.error("[suggest-forces] saved without columns the database doesn't have yet (migrations 0079/0080)");
      return batch;
    }
    const behind = error.code === "23514" || error.code === "42703" || error.code === "PGRST204";
    if (!behind) throw error;
    lastError = error;
  }
  throw lastError;
}

function without(row: ProposalInsert, keys: (keyof ProposalInsert)[]): ProposalInsert {
  const copy = { ...row };
  for (const k of keys) delete copy[k];
  return copy;
}

// A question that doesn't read as one is left out; the card then shows the title.
function cleanQuestion(q: string): string | null {
  const t = q.trim();
  return t.endsWith("?") && t.length <= 140 ? t : null;
}

/**
 * True once forces have been drafted for the project at all: one is on Signals, or any suggestion
 * was ever made (even if since dismissed). The Knowledge Base uses it to keep offering the
 * onboarding hand-off to a project that chose to add material first and hasn't drafted forces.
 */
export async function hasDraftedForces(projectId: string): Promise<boolean> {
  const supabase = createClient();
  const [signalsRes, proposalsRes] = await Promise.all([
    supabase.from("signals").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase.from("force_proposals").select("id", { count: "exact", head: true }).eq("project_id", projectId),
  ]);
  if (signalsRes.error) throw signalsRes.error;
  if (proposalsRes.error) throw proposalsRes.error;
  return (signalsRes.count ?? 0) + (proposalsRes.count ?? 0) > 0;
}

// The story has now been turned into suggestions (0069). Best-effort: before that migration runs
// the column doesn't exist, and a failed stamp only means the "your story changed" prompt may show
// once more, so it never fails the suggestion itself.
async function stampForcesSuggested(supabase: ReturnType<typeof createClient>, projectId: string): Promise<void> {
  const { error } = await supabase.from("project_narratives").update({ forces_suggested_at: new Date().toISOString() }).eq("project_id", projectId);
  if (error) console.error("[suggest-forces] couldn't record when forces were suggested", error.message);
}

export interface StoryForcesStatus {
  /** The project has a story and the 0069 column exists; false means "don't show any prompt". */
  available: boolean;
  /** Offer "Find what could shape my future": the story exists and is newer than the last suggestion. */
  needed: boolean;
  /** Forces were never suggested from this story (vs. the story changed since). */
  neverSuggested: boolean;
  storyUpdatedAt: string | null;
}

/**
 * Whether the team's story has changed since forces were last suggested from it (0069). Fails
 * quiet (needed: false) — including before the migration has run — so a missing column can only
 * hide the prompt, never break the page.
 */
export async function getStoryForcesStatus(projectId: string): Promise<StoryForcesStatus> {
  const none: StoryForcesStatus = { available: false, needed: false, neverSuggested: false, storyUpdatedAt: null };
  const supabase = createClient();
  const { data, error } = await supabase.from("project_narratives").select("updated_at, forces_suggested_at").eq("project_id", projectId).maybeSingle();
  if (error || !data) return none;
  const suggestedAt = data.forces_suggested_at;
  return {
    available: true,
    needed: !suggestedAt || new Date(data.updated_at).getTime() > new Date(suggestedAt).getTime(),
    neverSuggested: !suggestedAt,
    storyUpdatedAt: data.updated_at,
  };
}
