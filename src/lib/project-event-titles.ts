// Every event title already on a project — real events and suggestions still waiting for review —
// split into this force's and everyone else's (2026-12-26). The event drafters
// (draftEventsForForce, generateForPole) used to see only the current force's events, so drafting
// for several forces from the same story produced the same events under each of them.
// Not "use server": takes the caller's client and is only imported by server actions.
import type { createClient } from "@/lib/supabase/server";

export interface ProjectEventTitles {
  /** Events linked to this force, and suggestions waiting under it. */
  thisForce: string[];
  /** Every other event on the project, and suggestions waiting under other forces. */
  others: string[];
}

/** Whose events count as "this force's": a real signal, or a suggested one not yet kept (0080). */
export type EventOwner = { signalId: string } | { proposalId: string };

export async function loadProjectEventTitles(supabase: ReturnType<typeof createClient>, projectId: string, owner: string | EventOwner): Promise<ProjectEventTitles> {
  const who: EventOwner = typeof owner === "string" ? { signalId: owner } : owner;
  const signalId = "signalId" in who ? who.signalId : null;
  const proposalId = "proposalId" in who ? who.proposalId : null;
  const [eventsRes, linksRes, proposalsRes] = await Promise.all([
    supabase.from("events").select("id, title").eq("project_id", projectId),
    signalId ? supabase.from("event_signal_links").select("event_id").eq("signal_id", signalId) : Promise.resolve({ data: [] as { event_id: string }[], error: null }),
    supabase.from("event_proposals").select("*").eq("project_id", projectId).eq("status", "proposed"),
  ]);
  if (eventsRes.error) throw eventsRes.error;
  if (linksRes.error) throw linksRes.error;
  if (proposalsRes.error) throw proposalsRes.error;

  const linked = new Set(linksRes.data.map((l) => l.event_id));
  const thisForce: string[] = [];
  const others: string[] = [];
  for (const e of eventsRes.data) (linked.has(e.id) ? thisForce : others).push(e.title);
  // select("*"): force_proposal_id only exists once 0080 has run.
  for (const p of proposalsRes.data) {
    const mine = signalId ? p.signal_id === signalId : p.force_proposal_id === proposalId;
    (mine ? thisForce : others).push(p.title);
  }
  return { thisForce, others };
}
