"use server";

// Home's top strip (2026-12-27, beta feedback): the focal question, one next step with its
// "done when", and what changed since you were last here. One request, no AI.
import { createClient } from "@/lib/supabase/server";
import { getProjectStepStatus } from "./dashboard";
import { getFuturesProgress } from "@/lib/scenarios/futures-progress";
import { nextAction, visitWindow, type NextAction, type StepProgress } from "@/lib/next-step";
import { firstOpenStep, type StepId } from "@/lib/step-tracker";

export interface SinceItem {
  key: string;
  label: string; // e.g. "3 evidence changes from the news scan"
  route: string;
}

export interface HomeSummary {
  focalQuestion: string | null;
  horizon: string | null;
  next: NextAction;
  // since = when you were last here (null on a first visit); items are only what changed.
  since: { since: string | null; items: SinceItem[] };
  // The read-only sample project: no visit is recorded and there's no "since" panel.
  isSample: boolean;
}

type Supabase = ReturnType<typeof createClient>;

async function stepProgress(supabase: Supabase, projectId: string, step: StepId): Promise<StepProgress> {
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await q;
    if (error) throw error;
    return n ?? 0;
  };
  switch (step) {
    case "focal_question":
    case "matrix":
      return { step };
    case "knowledge":
      return { step, have: await count(supabase.from("insights").select("id", { count: "exact", head: true }).eq("project_id", projectId)) };
    case "signals":
      return { step, have: await count(supabase.from("signals").select("id", { count: "exact", head: true }).eq("project_id", projectId)) };
    case "strategy":
      return { step, have: await count(supabase.from("strategic_options").select("id", { count: "exact", head: true }).eq("project_id", projectId)) };
    case "monitoring": {
      const { data, error } = await supabase.from("event_scenario_links").select("event_id").eq("project_id", projectId);
      if (error) throw error;
      return { step, have: new Set(data.map((l) => l.event_id)).size };
    }
    case "futures": {
      const p = await getFuturesProgress(supabase, projectId);
      return { step, futures: p.scenarios, written: p.written, rated: p.rated, chained: p.chained };
    }
  }
}

const URGENCY_RANK = { urgent: 0, high: 1, medium: 2 } as const;
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

async function sinceLastVisit(supabase: Supabase, projectId: string, userId: string): Promise<HomeSummary["since"]> {
  const { data: row } = await supabase.from("project_visits").select("last_seen_at, previous_seen_at").eq("project_id", projectId).eq("profile_id", userId).maybeSingle();
  const w = visitWindow(row ?? null, new Date());
  // Record this visit. Best effort: a failure here must not break Home.
  const { error: saveError } = await supabase.from("project_visits").upsert({ project_id: projectId, profile_id: userId, ...w.store }, { onConflict: "project_id,profile_id" });
  if (saveError) console.error("[home] failed to record the visit", saveError);
  if (!w.since) return { since: null, items: [] };
  const since = w.since;

  const head = { count: "exact" as const, head: true };
  const [scan, found, decisions, forces, events, ratings] = await Promise.all([
    supabase.from("event_likelihood_history").select("id", head).eq("project_id", projectId).eq("changed_by", "scan").gt("created_at", since),
    supabase.from("discovered_events").select("id", head).eq("project_id", projectId).eq("dc_status", "pending").gt("found_at", since),
    supabase.from("action_cards").select("id", head).eq("project_id", projectId).eq("status", "pending").gt("created_at", since),
    supabase.from("signals").select("id", head).eq("project_id", projectId).gt("created_at", since),
    supabase.from("events").select("id", head).eq("project_id", projectId).neq("created_via", "chain").gt("created_at", since),
    supabase.from("scenario_ratings").select("scenario_id", head).eq("project_id", projectId).gt("rated_at", since),
  ]);
  const c = (r: { count: number | null; error: unknown }) => (r.error ? 0 : (r.count ?? 0));
  const items: SinceItem[] = [];
  if (c(scan)) items.push({ key: "scan", label: `${n(c(scan), "evidence change")} from the news scan`, route: "/monitoring" });
  if (c(found)) items.push({ key: "found", label: `${n(c(found), "new event")} found, waiting for review`, route: "/monitoring" });
  if (c(decisions)) items.push({ key: "decisions", label: `${n(c(decisions), "new decision")} waiting`, route: "/strategy" });
  if (c(forces)) items.push({ key: "forces", label: `${n(c(forces), "signal")} added`, route: "/signals" });
  if (c(events)) items.push({ key: "events", label: `${n(c(events), "event")} added`, route: "/signals" });
  if (c(ratings)) items.push({ key: "ratings", label: `${n(c(ratings), "future")} re-rated, which can change the target`, route: "/futures" });
  return { since, items };
}

export async function getHomeSummary(projectId: string): Promise<HomeSummary> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Not signed in.");

  const [{ data: project, error: projectError }, status, { data: sampleId }] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon").eq("id", projectId).single(),
    getProjectStepStatus(projectId),
    supabase.rpc("sample_project_id"),
  ]);
  const isSample = !!sampleId && sampleId === projectId;
  if (projectError) throw projectError;

  const open = firstOpenStep(status);
  const [progress, topDecision, since] = await Promise.all([
    open ? stepProgress(supabase, projectId, open.id) : Promise.resolve(null),
    open
      ? Promise.resolve(null)
      : supabase
          .from("action_cards")
          .select("title, urgency")
          .eq("project_id", projectId)
          .eq("status", "pending")
          .then(({ data }) => [...(data ?? [])].sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency])[0] ?? null),
    isSample ? Promise.resolve({ since: null, items: [] }) : sinceLastVisit(supabase, projectId, auth.user.id),
  ]);

  return {
    focalQuestion: project.refined_focal_question?.trim() || project.focal_question?.trim() || null,
    horizon: project.horizon ?? null,
    next: nextAction(status, progress, topDecision),
    since,
    isSample,
  };
}
