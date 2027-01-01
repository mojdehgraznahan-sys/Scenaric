"use server";

// One-click fixes for a signal that's really an event (design/2027-01-01-signals-events-flow
// Phase 6), offered on the "This reads like an event, not a signal" notice on a signal card:
//   - moveSignalUnderAsEvent: it's evidence for a signal the team already has. It becomes an
//     event pushing that signal one way, and the wrongly filed signal goes.
//   - rewordSignalKeepingEvent: take the AI's better wording for the signal, and keep the
//     original wording as its first event, so nothing the team wrote is lost.
// The user always chooses which way the event pushes; nothing here guesses it.
import { createClient } from "@/lib/supabase/server";
import { createEvent } from "./events";
import { deleteSignal, updateSignal } from "./signals";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SignalFixResult = { ok: true; inboxed: number } | { ok: false; error: string };

async function loadSignal(projectId: string, id: string) {
  const supabase = createClient();
  const { data, error } = await supabase.from("signals").select("id, title, body, category, pole_a, pole_b").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Turn signal `signalId` into an event under `targetSignalId`, pushing toward `side`, then remove
 * the old signal. Events that were only under the old signal go to the inbox to be re-attached
 * (their direction was relative to the old signal's ends, which no longer exist).
 * Refused for a signal the team's futures are built on.
 */
export async function moveSignalUnderAsEvent(projectId: string, signalId: string, targetSignalId: string, side: "a" | "b"): Promise<SignalFixResult> {
  try {
    // The id goes into a PostgREST or() filter below, so only ever a plain UUID.
    if (!UUID.test(signalId) || !UUID.test(targetSignalId)) return { ok: false, error: "That signal no longer exists. Reload and try again." };
    if (signalId === targetSignalId) return { ok: false, error: "Pick a different signal to move it under." };
    const supabase = createClient();
    const [signal, target] = await Promise.all([loadSignal(projectId, signalId), loadSignal(projectId, targetSignalId)]);
    if (!signal || !target) return { ok: false, error: "That signal no longer exists. Reload and try again." };

    const { data: axes, error: axesError } = await supabase
      .from("axes")
      .select("id")
      .eq("project_id", projectId)
      .or(`x_signal_id.eq.${signalId},y_signal_id.eq.${signalId}`)
      .limit(1);
    if (axesError) throw axesError;
    if (axes.length > 0) return { ok: false, error: "Your futures are built on this signal, so it can't be moved. Change your axes on the Matrix first." };

    // Which of its events would be left with no signal at all.
    const { data: links, error: linksError } = await supabase.from("event_signal_links").select("event_id, signal_id").eq("project_id", projectId);
    if (linksError) throw linksError;
    const mine = new Set(links.filter((l) => l.signal_id === signalId).map((l) => l.event_id));
    const elsewhere = new Set(links.filter((l) => l.signal_id !== signalId).map((l) => l.event_id));
    const inboxed = Array.from(mine).filter((id) => !elsewhere.has(id)).length;

    const { data: insight } = await supabase.from("signal_insight_links").select("insight_id").eq("signal_id", signalId).limit(1).maybeSingle();

    await createEvent({
      projectId,
      title: signal.title,
      description: signal.body || undefined,
      category: signal.category,
      status: "possible",
      source: "Moved here from your signals",
      createdVia: insight ? "insight" : "manual",
      insightId: insight?.insight_id ?? null,
      links: [{ signalId: targetSignalId, side }],
    });
    await deleteSignal(projectId, signalId);
    return { ok: true, inboxed };
  } catch (err) {
    console.error("[signal-fixes] move signal under as event failed", err);
    return { ok: false, error: "Couldn't move it. Try again." };
  }
}

/**
 * Reword the signal to `proposed`, and add its old wording as an event under it, pushing toward
 * `side` of the new ends. The signal keeps its id, events, Matrix place and everything else.
 */
export async function rewordSignalKeepingEvent(
  projectId: string,
  signalId: string,
  proposed: { title: string; poleA: string; poleB: string },
  side: "a" | "b"
): Promise<SignalFixResult> {
  try {
    const signal = await loadSignal(projectId, signalId);
    if (!signal) return { ok: false, error: "That signal no longer exists. Reload and try again." };
    const title = proposed.title.trim();
    const poleA = proposed.poleA.trim();
    const poleB = proposed.poleB.trim();
    if (!title || !poleA || !poleB) return { ok: false, error: "The suggested wording is incomplete." };

    await updateSignal({ projectId, id: signalId, title, poleA, poleB });
    await createEvent({
      projectId,
      title: signal.title,
      description: signal.body || undefined,
      category: signal.category,
      status: "possible",
      source: "Your original wording of this signal",
      createdVia: "manual",
      links: [{ signalId, side }],
    });
    return { ok: true, inboxed: 0 };
  } catch (err) {
    console.error("[signal-fixes] reword signal keeping event failed", err);
    return { ok: false, error: "Couldn't reword it. Try again." };
  }
}
