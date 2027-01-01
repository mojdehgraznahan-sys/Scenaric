import "server-only";

// Industry research as input to drafting (design/2027-01-01-signals-events-flow, Phase 2).
//
// researchIndustry (actions/ai-industry-research.ts) stores each run's findings, every one with a
// real source URL, in research_findings. suggestForces and draftEventsForForce read the latest
// finished run's findings directly, so research done during onboarding shapes the first signals
// and events without the user having to confirm each finding in the Knowledge Base first.
// Anything drawn from a finding is labelled "Research" and links to its source, and still waits
// for the user to keep it.
//
// Plain module, not "use server": these take the caller's Supabase client and must never be
// callable from the browser.
import type { createClient } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createClient>;

export interface ResearchFindingInput {
  id: string;
  category: string;
  text: string;
  sourceUrl: string;
  sourceTitle: string | null;
}

/** The latest finished research run's findings for the project, oldest first. Empty if none. */
export async function loadLatestResearchFindings(supabase: Supabase, projectId: string): Promise<ResearchFindingInput[]> {
  const { data: run, error } = await supabase
    .from("research_runs")
    .select("id")
    .eq("project_id", projectId)
    .eq("status", "done")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!run) return [];
  const { data, error: findingsError } = await supabase
    .from("research_findings")
    .select("id, category, text, source_url, source_title")
    .eq("run_id", run.id)
    .order("created_at", { ascending: true });
  if (findingsError) throw findingsError;
  return data.map((f) => ({ id: f.id, category: f.category, text: f.text, sourceUrl: f.source_url, sourceTitle: f.source_title }));
}

// A run still "running" after this long has died without recording it; don't wait on it.
const STALE_RUN_MS = 4 * 60 * 1000;
const POLL_MS = 2000;

/**
 * If the project has research in progress (onboarding starts it in the background), wait up to
 * `maxMs` for it to finish, so the drafts can use it. Returns whether any run is still going
 * when it gives up. Never throws: research is a bonus, not a requirement.
 */
export async function waitForRunningResearch(supabase: Supabase, projectId: string, maxMs = 20000): Promise<boolean> {
  const deadline = Date.now() + maxMs;
  for (;;) {
    const since = new Date(Date.now() - STALE_RUN_MS).toISOString();
    const { data, error } = await supabase
      .from("research_runs")
      .select("id")
      .eq("project_id", projectId)
      .eq("status", "running")
      .gte("started_at", since)
      .limit(1);
    if (error) {
      console.error("[research] couldn't check for running research", error.message);
      return false;
    }
    if (data.length === 0) return false;
    if (Date.now() + POLL_MS > deadline) return true;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

/** The short label for a finding's link: its page title, else the site's name. */
export function researchCitationTitle(f: Pick<ResearchFindingInput, "sourceTitle" | "sourceUrl">): string {
  if (f.sourceTitle?.trim()) return f.sourceTitle.trim();
  try {
    return new URL(f.sourceUrl).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}
