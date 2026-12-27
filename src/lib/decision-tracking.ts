// Shared "tracked event" fetch — used by both the decision-scan cron
// (src/lib/actions/decision-scan.ts, via createAdminClient) and the Monitoring/Strategy/Home
// data loader (src/lib/actions/decisions.ts, via the caller's own session client). Lives
// outside src/lib/actions/* (which is all "use server", and Next.js requires every top-level
// export of a "use server" file to be an async function — the sync helpers here would fail
// that, same reason src/lib/indicator-status.ts and src/lib/decision-model.ts live outside
// actions/ too). Takes the Supabase client as a parameter rather than constructing its own,
// same convention as project-integrations.ts's getConnectedSlackWebhookUrl.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { buildHistFromHistory, type LikelihoodLevel, type StorylinePhase, type TrackedEvent } from "@/lib/decision-model";

export function likelihoodTextToLevel(status: "observed" | "possible", likelihood: "Low" | "Medium" | "High" | null): LikelihoodLevel {
  if (status === "observed") return 4;
  if (likelihood === "High") return 3;
  if (likelihood === "Low") return 1;
  return 2; // Medium, or unset — a reasonable, honest default rather than guessing further
}

export interface TrackedEventRow {
  eventId: string;
  title: string;
  impact: number;
  phase: StorylinePhase;
  lever: "shape" | "influence" | "watch" | null;
  forceId: string | null;
  forceTitle: string;
  pole: string;
  // Raw a/b side of `pole` above — Monitoring/Strategy only ever show the resolved pole text,
  // but the Home futures compass (compassPosition()) needs the raw letter to know which end
  // of the axis force this event pulls toward.
  side: "a" | "b" | null;
  supports: string[];
  currentLevel: LikelihoodLevel;
  history: HistoryEntry[];
  // Where the level tracking started from — shown in Monitoring so a starting guess is never
  // passed off as evidence or as someone's manual update. Null when the first history row is a
  // real change (a named person's edit, or a scan) rather than a seed.
  startOrigin: StartOrigin | null;
  // When tracking began: the earliest history row. Null before the event's first history row
  // is seeded. Monitoring compares it with the last scan to say "Not checked yet".
  trackedSince: string | null;
}

// ai: drafted by AI (Signals suggestions, Knowledge Base insights, news matches) — the level is
//     the AI's guess. team: created by hand, or a chain step the team rated on the Storyline.
// default: no likelihood was ever set, so it started at Medium. indicator: carried over from a
// retired indicator. observed: the event had already happened when tracking started.
export type StartOrigin = "ai" | "team" | "default" | "indicator" | "observed";

// Seed rows are written by seedMissingHistory (below) and indicators-retirement-seed.ts; both
// mark them only by their cite text, so recognise them the same way.
const SEED_CITE_PREFIX = "Seeded from";
const INDICATOR_SEED_CITE_PREFIX = "Seeded from the retired indicator";

export function isSeedEntry(h: HistoryEntry): boolean {
  return h.changedBy === "user" && !h.changedByName && (h.cite ?? "").startsWith(SEED_CITE_PREFIX);
}

function startOriginFor(
  event: { status: "observed" | "possible"; likelihood: "Low" | "Medium" | "High" | null; created_via: string },
  history: HistoryEntry[]
): StartOrigin | null {
  const first = [...history].sort((a, b) => a.observedAt.localeCompare(b.observedAt))[0];
  if (first) {
    if (!isSeedEntry(first)) return null;
    if ((first.cite ?? "").startsWith(INDICATOR_SEED_CITE_PREFIX)) return "indicator";
  }
  if (event.status === "observed") return "observed";
  if (!event.likelihood) return "default";
  return event.created_via === "manual" || event.created_via === "chain" ? "team" : "ai";
}

export interface HistoryEntry {
  level: number;
  observedAt: string;
  cite: string | null;
  sourceTitle: string | null;
  sourceUrl: string | null;
  changedBy: "scan" | "user";
  // Resolved display name of the person who made a 'user' change, never the raw user id —
  // null for 'scan' rows and for pre-attribution rows (changed_by_user_id predates
  // 0048_monitoring_undo_and_attribution.sql).
  changedByName: string | null;
}

// Every event with at least one event_scenario_links row is "tracked". Pulls the supporting
// scenario ids, lever classification, representative force/pole (an event may link to several
// signals via event_signal_links — the first one, by created_at, stands in as "the" force the
// same way decision-data.js's mock gives each tracked event exactly one), and the full
// likelihood history (for resampling onto the window, not just the latest level).
export async function fetchTrackedEvents(supabase: SupabaseClient<Database>, projectId: string): Promise<TrackedEventRow[]> {
  const { data: links, error: linksError } = await supabase
    .from("event_scenario_links")
    .select("event_id, scenario_id, phase, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (linksError) throw linksError;
  if (links.length === 0) return [];

  const eventIds = Array.from(new Set(links.map((l) => l.event_id)));
  const supportsByEvent = new Map<string, string[]>();
  const phaseByEvent = new Map<string, StorylinePhase>();
  for (const link of links) {
    const supports = supportsByEvent.get(link.event_id) ?? [];
    supports.push(link.scenario_id);
    supportsByEvent.set(link.event_id, supports);
    if (!phaseByEvent.has(link.event_id)) phaseByEvent.set(link.event_id, link.phase as StorylinePhase); // earliest link wins (ordered above)
  }

  const [eventsResult, leversResult, signalLinksResult, historyResult] = await Promise.all([
    supabase.from("events").select("id, title, impact, status, likelihood, created_via").in("id", eventIds),
    supabase.from("event_levers").select("event_id, lever").in("event_id", eventIds),
    supabase.from("event_signal_links").select("event_id, signal_id, side, created_at").in("event_id", eventIds).order("created_at", { ascending: true }),
    supabase
      .from("event_likelihood_history")
      .select("event_id, level, observed_at, cite, source_title, source_url, changed_by, changed_by_user_id")
      .in("event_id", eventIds),
  ]);
  if (eventsResult.error) throw eventsResult.error;
  if (leversResult.error) throw leversResult.error;
  if (signalLinksResult.error) throw signalLinksResult.error;
  if (historyResult.error) throw historyResult.error;

  // Resolve each 'user' row's editor to a display name up front — Monitoring must never show
  // a raw changed_by_user_id, and this is the one place the whole history list goes through.
  const editorIds = Array.from(new Set(historyResult.data.map((r) => r.changed_by_user_id).filter((id): id is string => !!id)));
  const { data: editorProfiles, error: editorsError } = editorIds.length
    ? await supabase.from("profiles").select("id, name, email").in("id", editorIds)
    : { data: [] as { id: string; name: string | null; email: string }[], error: null };
  if (editorsError) throw editorsError;
  const editorNameById = new Map(editorProfiles.map((p) => [p.id, p.name ?? p.email]));

  const leverByEvent = new Map(leversResult.data.map((l) => [l.event_id, l.lever as "shape" | "influence" | "watch"]));
  const signalLinkByEvent = new Map<string, { signalId: string; side: "a" | "b" | null }>();
  for (const l of signalLinksResult.data) if (!signalLinkByEvent.has(l.event_id)) signalLinkByEvent.set(l.event_id, { signalId: l.signal_id, side: l.side });

  const signalIds = Array.from(new Set(Array.from(signalLinkByEvent.values()).map((v) => v.signalId)));
  const { data: signals, error: signalsError } = signalIds.length
    ? await supabase.from("signals").select("id, title, pole_a, pole_b").in("id", signalIds)
    : { data: [] as { id: string; title: string; pole_a: string | null; pole_b: string | null }[], error: null };
  if (signalsError) throw signalsError;
  const signalById = new Map(signals.map((s) => [s.id, s]));

  const historyByEvent = new Map<string, HistoryEntry[]>();
  for (const row of historyResult.data) {
    const rows = historyByEvent.get(row.event_id) ?? [];
    rows.push({
      level: row.level,
      observedAt: row.observed_at,
      cite: row.cite,
      sourceTitle: row.source_title,
      sourceUrl: row.source_url,
      changedBy: row.changed_by as "scan" | "user",
      changedByName: row.changed_by_user_id ? editorNameById.get(row.changed_by_user_id) ?? null : null,
    });
    historyByEvent.set(row.event_id, rows);
  }

  return eventsResult.data.map((e) => {
    const link = signalLinkByEvent.get(e.id) ?? null;
    const signal = link ? signalById.get(link.signalId) : null;
    const history = historyByEvent.get(e.id) ?? [];
    const seedLevel = likelihoodTextToLevel(e.status, e.likelihood);
    const currentLevel = history.length ? ([...history].sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0].level as LikelihoodLevel) : seedLevel;
    return {
      eventId: e.id,
      title: e.title,
      impact: e.impact ?? 3,
      phase: phaseByEvent.get(e.id)!,
      lever: leverByEvent.get(e.id) ?? null,
      forceId: link?.signalId ?? null,
      forceTitle: signal?.title ?? "(unlinked)",
      pole: link?.side === "a" ? (signal?.pole_a ?? "") : (signal?.pole_b ?? ""),
      side: link?.side ?? null,
      supports: supportsByEvent.get(e.id) ?? [],
      currentLevel,
      history,
      startOrigin: startOriginFor(e, history),
      trackedSince: history.length ? history.reduce((min, h) => (h.observedAt < min ? h.observedAt : min), history[0].observedAt) : null,
    };
  });
}

// A tracked event with no history row yet (just linked, never scanned) gets one seeded from
// its own events.status/likelihood — changed_by 'user' since this reflects data the project
// already had, not something the scan itself discovered. Only ever runs once per event.
export async function seedMissingHistory(supabase: SupabaseClient<Database>, projectId: string, tracked: TrackedEventRow[]): Promise<void> {
  const unseeded = tracked.filter((t) => t.history.length === 0);
  if (unseeded.length === 0) return;
  const { error } = await supabase.from("event_likelihood_history").insert(
    unseeded.map((t) => ({
      project_id: projectId,
      event_id: t.eventId,
      level: t.currentLevel,
      changed_by: "user" as const,
      cite: "Seeded from the event's existing likelihood.",
    }))
  );
  if (error) throw error;
}

export function toTrackedEvent(row: TrackedEventRow, points: Date[]): TrackedEvent {
  return {
    eventId: row.eventId,
    impact: row.impact,
    phase: row.phase,
    lever: row.lever,
    supports: row.supports,
    hist: buildHistFromHistory(row.history, points, row.currentLevel),
  };
}
