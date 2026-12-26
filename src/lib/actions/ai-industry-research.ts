"use server";

// Onboarding v3 "research-industry" (design/handoff/2026-12-25, Prompt 6) — the industry
// research panel beside every onboarding step and in Settings › Project.
//
// The ONLY onboarding/Settings step allowed to search the web (SCHWARTZ_METHODOLOGY_SKILL.md,
// "A second narrow, explicit exception"; step onboarding.research_industry). It runs only on the
// user's click, at most 3 times per project per hour. Every finding must carry a real source
// URL — any without one is dropped — and each is also added to the Knowledge Base as an
// UNCONFIRMED research_suggestion: nothing becomes a signal until the user confirms it.
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";
import { AIWebSearchError, ValidationError } from "@/lib/ai/errors";
import { horizonLabel, RESEARCH_RUNS_PER_HOUR } from "@/lib/onboarding/config";

const CATEGORIES = ["Competitors", "Regulation", "Market", "Technology", "Macro"] as const;
type Category = (typeof CATEGORIES)[number];

const ResearchSchema = z.object({
  findings: z
    .array(
      z.object({
        category: z.enum(CATEGORIES),
        text: z.string(),
        source_url: z.string(),
        source_title: z.string().nullable(),
        published_at: z.string().nullable(),
      })
    )
    .max(8),
});

const RESEARCH_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Using web search, find 5-6 recent, concrete developments
relevant to a company in this industry facing this decision. Cover competitors, regulation,
market, technology and macro (at least three of these).

Input: { industry, company: string | null, decision: string | null, horizon }

Rules:
- Each finding is ONE plain sentence stating a specific, recent development — who did what, or
  what changed — not a generic trend statement.
- source_url and source_title must be the real page you found it on. Never invent a URL. If you
  can't find a source for something, leave it out.
- published_at is the source's date (ISO 8601) if shown, else null.
- Never mention a methodology or book. Never rank or judge the company's options.

Output: { findings: [{ category: "Competitors"|"Regulation"|"Market"|"Technology"|"Macro",
  text, source_url, source_title, published_at }] }`;

export interface ResearchFinding {
  id: string;
  category: string;
  text: string;
  sourceUrl: string;
  sourceTitle: string | null;
  publishedAt: string | null;
}

export interface IndustryResearch {
  runId: string;
  industry: string;
  finishedAt: string | null;
  findings: ResearchFinding[];
  /** How many more runs are allowed this hour. */
  runsLeftThisHour: number;
}

function isHttpUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// Knowledge Base placement: actors (competitors, regulators) are local "key forces"; market,
// technology and macro developments are STEEP "driving forces".
function suggestionFor(category: Category): { step: "key_forces" | "driving_forces"; actor_type: "competitor" | "regulator" | null; category: "Economic" | "Technology" | "Political" | null } {
  switch (category) {
    case "Competitors":
      return { step: "key_forces", actor_type: "competitor", category: null };
    case "Regulation":
      return { step: "key_forces", actor_type: "regulator", category: null };
    case "Technology":
      return { step: "driving_forces", actor_type: null, category: "Technology" };
    default:
      return { step: "driving_forces", actor_type: null, category: "Economic" };
  }
}

async function runsInLastHour(supabase: ReturnType<typeof createClient>, projectId: string): Promise<{ count: number; oldest: string | null }> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("research_runs")
    .select("started_at")
    .eq("project_id", projectId)
    .gte("started_at", since)
    .order("started_at", { ascending: true });
  if (error) throw error;
  return { count: data.length, oldest: data[0]?.started_at ?? null };
}

export async function getLatestIndustryResearch(projectId: string): Promise<IndustryResearch | null> {
  const supabase = createClient();
  const { data: run, error } = await supabase
    .from("research_runs")
    .select("id, industry, finished_at")
    .eq("project_id", projectId)
    .eq("status", "done")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const { count } = await runsInLastHour(supabase, projectId);
  if (!run) return null;
  const { data: findings, error: findingsError } = await supabase
    .from("research_findings")
    .select("id, category, text, source_url, source_title, published_at")
    .eq("run_id", run.id)
    .order("created_at", { ascending: true });
  if (findingsError) throw findingsError;
  return {
    runId: run.id,
    industry: run.industry,
    finishedAt: run.finished_at,
    findings: findings.map((f) => ({ id: f.id, category: f.category, text: f.text, sourceUrl: f.source_url, sourceTitle: f.source_title, publishedAt: f.published_at })),
    runsLeftThisHour: Math.max(0, RESEARCH_RUNS_PER_HOUR - count),
  };
}

export async function researchIndustry(projectId: string): Promise<IndustryResearch> {
  const supabase = createClient();

  const [{ data: project, error: projectError }, { data: answers, error: answersError }] = await Promise.all([
    supabase.from("projects").select("industry, company, horizon").eq("id", projectId).single(),
    supabase.from("onboarding_answers").select("decision_5to10yr").eq("project_id", projectId).maybeSingle(),
  ]);
  if (projectError) throw projectError;
  if (answersError) throw answersError;
  if (!project.industry) throw new ValidationError("Choose an industry first.");

  const recent = await runsInLastHour(supabase, projectId);
  if (recent.count >= RESEARCH_RUNS_PER_HOUR) {
    const nextAt = recent.oldest ? new Date(new Date(recent.oldest).getTime() + 60 * 60 * 1000) : null;
    const when = nextAt ? ` Try again after ${nextAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC.` : "";
    throw new ValidationError(`Research can run ${RESEARCH_RUNS_PER_HOUR} times an hour for each project.${when}`);
  }

  const { data: run, error: runError } = await supabase
    .from("research_runs")
    .insert({ project_id: projectId, industry: project.industry })
    .select("id")
    .single();
  if (runError) throw runError;

  const fail = async (message: string) => {
    await supabase.from("research_runs").update({ status: "failed", error: message.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", run.id);
  };

  let output: z.infer<typeof ResearchSchema>;
  try {
    output = await runStructured({
      step: "onboarding.research_industry",
      projectId,
      taskPrompt: RESEARCH_TASK_PROMPT,
      input: {
        industry: project.industry,
        company: project.company,
        decision: answers?.decision_5to10yr ?? null,
        horizon: horizonLabel(project.horizon),
      },
      schema: ResearchSchema,
      effort: "medium",
      webSearch: { maxUses: 6 },
      maxTokens: 4000,
    });
  } catch (err) {
    await fail(err instanceof Error ? err.message : String(err));
    if (err instanceof Anthropic.APIError) throw new AIWebSearchError(err);
    throw err;
  }

  const kept = output.findings
    .map((f) => ({ ...f, text: f.text.trim(), source_url: f.source_url.trim() }))
    .filter((f) => f.text && isHttpUrl(f.source_url))
    .slice(0, 6);
  const publishedAt = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null);

  if (kept.length > 0) {
    const { error: findingsError } = await supabase.from("research_findings").insert(
      kept.map((f) => ({
        run_id: run.id,
        project_id: projectId,
        category: f.category,
        text: f.text,
        source_url: f.source_url,
        source_title: f.source_title,
        published_at: publishedAt(f.published_at),
      }))
    );
    if (findingsError) {
      await fail(findingsError.message);
      throw findingsError;
    }

    // Into the Knowledge Base as unconfirmed, externally sourced suggestions — same table and
    // confirm flow as the Signals page's own research scans.
    const { error: suggestionError } = await supabase.from("research_suggestions").upsert(
      kept.map((f) => {
        const place = suggestionFor(f.category);
        return {
          project_id: projectId,
          step: place.step,
          source: "external_research",
          title: f.text.length > 140 ? f.text.slice(0, 137) + "…" : f.text,
          body: f.text,
          category: place.category,
          actor_type: place.actor_type,
          citation_title: f.source_title,
          citation_url: f.source_url,
        };
      }),
      { onConflict: "project_id,step,title", ignoreDuplicates: true }
    );
    if (suggestionError) console.error("[research] couldn't add findings to the Knowledge Base", suggestionError);
  }

  const { error: doneError } = await supabase.from("research_runs").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", run.id);
  if (doneError) throw doneError;

  revalidatePath("/knowledge");
  const latest = await getLatestIndustryResearch(projectId);
  if (!latest) throw new Error("Research finished but couldn't be read back.");
  return latest;
}
