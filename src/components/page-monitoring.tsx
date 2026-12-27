"use client";

// Monitoring v2 (design/2026-10-05/02-monitoring/PROMPTS.md) — which future is arriving, what
// moved it, and what to do about it. Replaces the old indicators-based page entirely (Phase 1
// plan, Finding 1): indicators/indicator_readings stay in the DB untouched for the retirement
// grace period, but nothing here reads them anymore. Reference:
// design/2026-10-05/02-monitoring/Monitoring Standalone.html's PageMonitoring, wired to real
// data via useDecisions(projectId) instead of the mockup's window.FM_DECISIONS/DecisionStore.
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Pager, clampPage } from "@/components/ui/pager";
import { toast } from "@/components/ui/use-toast";
import { StepNotReady } from "@/components/step-not-ready";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { useDecisions } from "@/lib/use-decisions";
import { delta, eventMilestone, windowPoints, LIKELIHOOD_LEVELS, STORYLINE_PHASES } from "@/lib/decision-model";
import { desirabilityLabel, suggestTarget } from "@/lib/target-suggestion";
import { healthDisplay, momentumDisplay } from "@/lib/evidence";
import { isSeedEntry, toTrackedEvent, type StartOrigin, type TrackedEventRow } from "@/lib/decision-tracking";
import { DcSpark, DcTrend, DcScenarioDots, DcActionCard, DcBriefing, PHASE_LABEL, type ScenarioLite } from "@/components/decision-ui";
import { slPole } from "@/components/signals/pole";
import type { ActionCardRow } from "@/components/decision-ui";
import { TrackEventsPanel } from "@/components/monitoring/track-events-panel";
import { AssumptionsCard } from "@/components/monitoring/assumptions-card";
import { syncChainsToMonitoring, untrackEvent } from "@/lib/actions/event-monitoring";

type Filter = "All" | "Changed" | "Helps target" | "Works against";

// Shown on a tracked event until its first real change, so a starting estimate is never
// mistaken for evidence or for someone's manual update.
const START_ORIGIN_TEXT: Record<StartOrigin, string> = {
  ai: "Starting estimate, suggested by AI when the event was drafted. Not yet backed by news.",
  team: "Starting estimate, set by your team.",
  default: "No starting estimate was set, so it starts at Medium.",
  indicator: "Starting estimate, carried over from a retired indicator.",
  observed: "Had already happened when tracking started.",
};

// Long lists page instead of stretching the left column far past the right one.
const TRACKED_PAGE_SIZE = 8;
const INBOX_PAGE_SIZE = 4;

type ModeledRow = { row: TrackedEventRow; model: ReturnType<typeof toTrackedEvent> };
// Biggest weighted movers first — the order Tracked events is listed in.
const byMovement = (a: ModeledRow, b: ModeledRow) => Math.abs(delta(b.model) * b.model.impact) - Math.abs(delta(a.model) * a.model.impact);

function formatLastScan(ranAt: string): string {
  return new Date(ranAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function PageMonitoring() {
  const store = useStore();
  const navigate = useNavigate();
  const projectId = store.activeProjectId;
  const scenarios = React.useMemo(() => store.scenarios.filter((s) => !s.archived), [store.scenarios]);
  const scenariosLite: ScenarioLite[] = React.useMemo(() => scenarios.map((s) => ({ id: s.id, name: s.name, color: s.color })), [scenarios]);
  const scenarioById = React.useMemo(() => new Map(scenarios.map((s) => [s.id, s])), [scenarios]);
  const eventById = React.useMemo(() => new Map(store.events.map((e) => [e.id, e])), [store.events]);
  const signalById = React.useMemo(() => new Map(store.signals.map((s) => [s.id, s])), [store.signals]);

  const { data, loading, refresh, actOnCard, reviewDiscovery, setTarget } = useDecisions(projectId);
  const readOnly = store.user.orgRole === "viewer";
  const trackedIds = React.useMemo(() => new Set((data?.tracked ?? []).map((t) => t.eventId)), [data?.tracked]);
  // Two-step "Stop tracking" on a tracked row: first click asks, second click removes.
  const [confirmUntrack, setConfirmUntrack] = React.useState<string | null>(null);
  const stopTracking = async (eventId: string) => {
    if (!projectId) return;
    try {
      await untrackEvent(projectId, eventId);
      if (store.monitoringAskAiContext?.selectedEvent?.id === eventId) store.setMonitoringAskAiContext({ selectedEvent: null });
      await refresh();
    } catch (err) {
      console.error("[monitoring] failed to stop tracking event", err);
    } finally {
      setConfirmUntrack(null);
    }
  };
  // Each live future's chain is tracked by default (0070). Catch up once when Monitoring opens —
  // chains saved before this existed, or edited where no sync ran — then reload what's tracked.
  const [syncingChains, setSyncingChains] = React.useState(false);
  React.useEffect(() => {
    if (!projectId || readOnly) return;
    let cancelled = false;
    setSyncingChains(true);
    syncChainsToMonitoring(projectId)
      .then(async (r) => {
        if (cancelled || (!r.created && !r.untracked)) return;
        await Promise.all([refresh(), store.refreshEvents(projectId)]);
      })
      .catch((err) => console.error("[monitoring] couldn't sync chains", err))
      .finally(() => {
        if (!cancelled) setSyncingChains(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);
  const [filter, setFilter] = React.useState<Filter>("All");
  // Clicking a Scenario momentum card narrows Tracked events to that future's linked events
  // (toggle: clicking the selected card again clears it). Combines with the filter buttons.
  const [scenarioFocusId, setScenarioFocusId] = React.useState<string | null>(null);
  const [trackedPage, setTrackedPage] = React.useState(0);
  const [inboxPage, setInboxPage] = React.useState(0);
  const toggleScenarioFocus = (id: string) => {
    setScenarioFocusId((cur) => (cur === id ? null : id));
    setTrackedPage(0);
  };
  const [briefingOpen, setBriefingOpen] = React.useState(false);

  // Ask AI's "Explain this event's likelihood" scoping — click a tracked-event row to select
  // it (toggle: clicking the same row again deselects), same contract store.tsx's
  // monitoringAskAiContext comment already describes but was never actually wired up here.
  const selectEventForAskAi = (eventId: string, title: string) => {
    const current = store.monitoringAskAiContext?.selectedEvent;
    store.setMonitoringAskAiContext(current?.id === eventId ? { selectedEvent: null } : { selectedEvent: { id: eventId, title } });
  };

  // Deep link from Home's charts (design/2026-10-05/04-home-ceo-view/PROMPTS.md Prompt 2:
  // "Each chart element links to its source event in Monitoring,
  // /app/monitoring?event={id}") — scrolls to and briefly highlights that event's row once
  // it's loaded, rather than leaving the query param a no-op.
  const searchParams = useSearchParams();
  const highlightEventId = searchParams.get("event");

  const points = React.useMemo(() => windowPoints(), []);
  // Wildcards are tracked server-side like anything else once linked to a scenario, but don't
  // belong in the main list (handoff Prompt 2, edge case) — split them out here using the real
  // events list already loaded by useStore(), rather than adding an is_wildcard column to
  // TrackedEventRow just for this one filter.
  const { mainTracked, wildcardTracked } = React.useMemo(() => {
    const main: TrackedEventRow[] = [];
    const wild: TrackedEventRow[] = [];
    for (const t of data?.tracked ?? []) (eventById.get(t.eventId)?.wildcard ? wild : main).push(t);
    return { mainTracked: main, wildcardTracked: wild };
  }, [data?.tracked, eventById]);

  const modeled = React.useMemo(() => mainTracked.map((row) => ({ row, model: toTrackedEvent(row, points) })), [mainTracked, points]);
  const trackedById = React.useMemo(() => new Map(mainTracked.map((t) => [t.eventId, t])), [mainTracked]);

  // The linked event may sit on a later page: turn to it first, then scroll to it (once).
  const scrolledToHighlight = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!highlightEventId || !data || scrolledToHighlight.current === highlightEventId) return;
    const el = document.getElementById(`dc-event-${highlightEventId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      scrolledToHighlight.current = highlightEventId;
      return;
    }
    // On load the list is unfiltered, so its order is just the movement sort.
    const idx = [...modeled].sort(byMovement).findIndex((m) => m.row.eventId === highlightEventId);
    if (idx >= 0) setTrackedPage(Math.floor(idx / TRACKED_PAGE_SIZE));
  }, [highlightEventId, data, modeled, trackedPage]);

  if (!projectId) {
    return <div className="flex-1 p-5 text-sm text-muted-foreground">Select a project to see Monitoring.</div>;
  }
  if (loading && !data) {
    return <div className="flex-1 p-5 text-sm text-muted-foreground">Loading…</div>;
  }
  if (!data) {
    return <div className="flex-1 p-5 text-sm text-muted-foreground">Couldn&apos;t load Monitoring. Try reloading.</div>;
  }

  // No futures yet: Storyline can't help either, so send them to the Matrix where futures start.
  if (scenarios.length === 0 && !store.scenariosLoading) {
    return (
      <div className="scroll-y flex-1 overflow-y-auto p-5">
        <StepNotReady page="monitoring" />
      </div>
    );
  }

  if (mainTracked.length === 0 && wildcardTracked.length === 0) {
    return (
      <div className="scroll-y flex-1 overflow-y-auto p-5">
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <h2 className="m-0 text-lg font-semibold">Monitoring</h2>
          <div className="mt-0.5 text-[13px] text-muted-foreground">Which future is arriving, what moved it, and what to do about it.</div>
          <div className="mt-4 rounded-[10px] border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            {syncingChains ? (
              "Bringing in the events from your futures' chains…"
            ) : (
              <>
                Monitoring tracks the events in each future&apos;s chain automatically. Walk back from each future on the{" "}
                <button className="border-none bg-transparent p-0 font-medium text-brand-orange700 hover:underline" onClick={() => navigate("/storyline")}>
                  Storyline
                </button>{" "}
                and its events appear here. You can also track any other event below.
              </>
            )}
          </div>
        </div>
        <div className="mt-4">
          <AssumptionsCard />
        </div>
        <div className="mt-4">
          <TrackEventsPanel projectId={projectId} events={store.events} trackedIds={trackedIds} scenarios={scenariosLite} readOnly={readOnly} onTracked={refresh} />
        </div>
      </div>
    );
  }

  const target = data.targetScenarioId ? scenarioById.get(data.targetScenarioId) ?? null : null;
  const health = data.targetScenarioId ? data.healthByScenario[data.targetScenarioId] : null;
  // Null when there isn't enough evidence to judge the route yet (see src/lib/evidence.ts).
  const targetHealthLabel = data.targetScenarioId ? healthDisplay(health ?? undefined, data.evidenceByScenario[data.targetScenarioId]) : null;
  // Ratings from the Futures page only ever suggest a target; choosing one stays a click.
  const suggestion = suggestTarget(
    scenarios.map((s) => s.id),
    data.desirabilityByScenario,
    target?.id ?? null
  );
  const namesOf = (ids: string[]) => ids.map((id) => scenarioById.get(id)?.name).filter(Boolean).join(" and ");
  const pending = data.actions.filter((a) => a.status === "pending");
  const helps = (eventId: string) => (target ? (trackedById.get(eventId)?.supports.includes(target.id) ?? false) : false);

  const focusScenario = scenarioFocusId ? scenarios.find((s) => s.id === scenarioFocusId) ?? null : null;
  const rows = modeled
    .filter(({ row }) => !focusScenario || row.supports.includes(focusScenario.id))
    .filter(({ row, model }) => {
      if (filter === "All") return true;
      if (filter === "Changed") return delta(model) !== 0;
      if (filter === "Helps target") return helps(row.eventId);
      return !helps(row.eventId); // Works against
    })
    .sort(byMovement);
  const trackedPageNow = clampPage(trackedPage, rows.length, TRACKED_PAGE_SIZE);
  const pageRows = rows.slice(trackedPageNow * TRACKED_PAGE_SIZE, (trackedPageNow + 1) * TRACKED_PAGE_SIZE);

  // Ones still waiting for a decision come first, so reviewed ones don't fill the first page.
  const inboxSorted = [...data.inbox].sort((a, b) => Number(b.dc_status === "pending") - Number(a.dc_status === "pending"));
  const inboxPageNow = clampPage(inboxPage, inboxSorted.length, INBOX_PAGE_SIZE);
  const inboxPageRows = inboxSorted.slice(inboxPageNow * INBOX_PAGE_SIZE, (inboxPageNow + 1) * INBOX_PAGE_SIZE);

  const unfitDiscoveries = data.inbox.filter((n) => !n.fits && n.dc_status === "pending");

  const toneColor = health ? ({ low: "#10B981", mid: "#F59E0B", high: "#EF4444" }[health.tone]) : "#9CA3AF";

  const evidenceTitleFor = (card: ActionCardRow): string | null => {
    if (card.evidence_event_id) return trackedById.get(card.evidence_event_id)?.title ?? null;
    if (card.evidence_discovery_id) return data.inbox.find((d) => d.id === card.evidence_discovery_id)?.title ?? null;
    return null;
  };

  const resolveDiscoveryForce = (forceId: string, side: "a" | "b" | null) => {
    const signal = signalById.get(forceId);
    if (!signal) return { forceTitle: "(unknown force)", poleText: "" };
    return { forceTitle: signal.title, poleText: side ? slPole(signal, side) : signal.poleB };
  };

  const sectionHeader = (title: string, sub?: string, right?: React.ReactNode) => (
    <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="text-sm font-semibold text-brand-dark">{title}</div>
        {sub && <div className="mt-0.5 text-[12.5px] text-muted-foreground">{sub}</div>}
      </div>
      {right}
    </div>
  );

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="flex flex-col gap-4">
        {/* Header */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="m-0 text-lg font-semibold">Monitoring</h2>
              <div className="mt-0.5 text-[13px] text-muted-foreground">Which future is arriving, what moved it, and what to do about it.</div>
              <div className="mt-2 font-mono text-[11px] text-text-3">
                {data.lastScan ? `Last scan ${formatLastScan(data.lastScan.ran_at)} · ${data.lastScan.sources_scanned} sources` : "No scan yet. Set how often it runs in Settings › AI Analyst."}
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setBriefingOpen(true)}>
                <Icons.File size={12} /> Executive briefing
              </Button>
              <Button variant="primary" size="sm" onClick={() => navigate("/strategy")}>
                {pending.length} actions in Strategy <Icons.ArrowRight size={12} />
              </Button>
            </div>
          </div>

          {/* Target banner */}
          {target && health ? (
            <div className="mt-4 rounded-xl p-3.5" style={{ border: `1px solid ${target.color}` }}>
              {/* Label on its own row, so the name, the status and the button share one line. */}
              <div className="font-mono text-[11px] text-text-3">Target future</div>
              <div className="mt-1 grid items-center gap-4" style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
                <div className="flex items-center gap-2">
                  <span className="h-[9px] w-[9px] rounded-full" style={{ background: target.color }} />
                  <span className="text-[16px] font-semibold">{target.name}</span>
                </div>
                {targetHealthLabel ? (
                  <div className="text-[13px] leading-[1.55] text-[#374151]">
                    <b style={{ color: toneColor }}>{targetHealthLabel}.</b> {health.gaining.length} supporting event{health.gaining.length === 1 ? "" : "s"} gaining,{" "}
                    {health.weakening.length} weakening
                    {health.weakening[0] ? ` (${trackedById.get(health.weakening[0].eventId)?.title ?? "an untitled event"})` : ""}.{" "}
                    {health.blockersRising.length} blocker{health.blockersRising.length === 1 ? "" : "s"} rising.
                  </div>
                ) : (
                  <div className="text-[13px] leading-[1.55] text-[#4B5563]">
                    <b>Not enough information yet.</b> {momentumDisplay(data.momentumByScenario[target.id], data.evidenceByScenario[target.id]).note}
                  </div>
                )}
                <Button variant="ghost" size="sm" onClick={() => navigate("/strategy?tab=plan")}>
                  View route
                </Button>
              </div>
              {data.targetSource === "ratings" && (
                <div className="mt-2.5 border-t border-[#F3F4F6] pt-2.5 text-[12px] text-text-3">
                  Set by your ratings: rated “{desirabilityLabel(data.desirabilityByScenario[target.id])}”, your highest. To aim for a different future, click it on
                  Strategy.
                </div>
              )}
              {suggestion.kind === "mismatch" && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#F3F4F6] pt-2.5 text-[12.5px] text-[#92400E]">
                  <span>
                    Picked on purpose after rating, though your team rated {namesOf(suggestion.topIds)} “{desirabilityLabel(suggestion.topScore)}”
                    {suggestion.targetScore == null ? " and this one isn't rated" : ` and this one “${desirabilityLabel(suggestion.targetScore)}”`}. It goes back to
                    your ratings the next time someone changes a rating.
                  </span>
                  {!readOnly &&
                    (suggestion.topIds.length === 1 ? (
                      <button onClick={() => setTarget(suggestion.topIds[0], store.user.id || null)} className="font-semibold text-brand-orange700 hover:underline">
                        Use {scenarioById.get(suggestion.topIds[0])?.name} instead
                      </button>
                    ) : (
                      <button onClick={() => navigate("/strategy")} className="font-semibold text-brand-orange700 hover:underline">
                        Review in Strategy
                      </button>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-dashed border-border p-3.5 text-[13px] text-muted-foreground">
              {suggestion.kind === "suggest" ? (
                <>
                  <span>
                    No target future chosen yet. Your team rated <b className="text-brand-dark">{scenarioById.get(suggestion.scenarioId)?.name}</b>{" "}
                    “{desirabilityLabel(suggestion.score)}”, your highest rating.
                  </span>
                  {!readOnly && (
                    <Button variant="primary" size="sm" onClick={() => setTarget(suggestion.scenarioId, store.user.id || null)}>
                      Make it the target
                    </Button>
                  )}
                </>
              ) : (
                <span>
                  {suggestion.kind === "tie" ? `No target future chosen yet. ${namesOf(suggestion.scenarioIds)} share the highest rating. ` : ""}
                  Choose a target future in{" "}
                  <button onClick={() => navigate("/strategy")} className="font-semibold text-brand-orange700 underline">
                    Strategy
                  </button>
                  .
                </span>
              )}
            </div>
          )}
        </div>

        {/* Scenario momentum */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          {sectionHeader(
            "Scenario momentum",
            "Which futures are gaining ground, based on how their events have changed over the last 12 weeks. Click a future to see its events."
          )}
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))" }}>
            {scenarios.map((s) => {
              const m = data.momentumByScenario[s.id];
              const prog = data.progressByScenario[s.id] ?? 0;
              // Same events the Tracked events list shows for this future (wildcards excluded).
              // Only a confirmed level counts as occurred/high — a starting estimate isn't evidence.
              const mine = mainTracked.filter((t) => t.supports.includes(s.id));
              const confirmed = mine.filter((t) => data.eventEvidence[t.eventId]?.confirmed);
              const milestones = confirmed.map((t) => eventMilestone(t.currentLevel));
              const unconfirmedCount = mine.length - confirmed.length;
              const isTarget = s.id === target?.id;
              const md = momentumDisplay(m, data.evidenceByScenario[s.id]);
              const focused = focusScenario?.id === s.id;
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={focused}
                  title={focused ? "Show all tracked events" : `Show tracked events for ${s.name}`}
                  onClick={() => toggleScenarioFocus(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleScenarioFocus(s.id);
                    }
                  }}
                  className="flex cursor-pointer flex-col gap-2.5 rounded-xl p-3.5 transition-colors hover:bg-[#FAFAFA]"
                  style={{
                    border: isTarget || focused ? `1.5px solid ${s.color}` : "1px solid #E5E7EB",
                    ...(focused ? { background: "#FFF7ED", boxShadow: `0 0 0 2px ${s.color}33` } : {}),
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                    <span className="text-[13.5px] font-semibold">{s.name}</span>
                    {isTarget && <span className="ml-auto font-mono text-[11px]" style={{ color: s.color }}>Target</span>}
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className={cn("font-mono text-[22px] font-semibold", md.known ? "text-brand-dark" : "text-text-3")}>{md.arrow}</span>
                      <span className={cn("font-semibold", md.known ? "text-[15px]" : "text-[14px] text-[#4B5563]")}>{md.label}</span>
                    </div>
                    {md.note && <div className="mt-0.5 text-[11.5px] leading-[1.4] text-muted-foreground">{md.note}</div>}
                  </div>
                  <div>
                    <div className="grid grid-cols-5 gap-[3px]">
                      {STORYLINE_PHASES.map((phase, i) => (
                        <span key={phase} title={PHASE_LABEL[phase]} className="h-[5px] rounded-sm" style={{ background: i < prog ? s.color : "#F3F4F6" }} />
                      ))}
                    </div>
                    <div className="mt-1 text-[11.5px] text-muted-foreground">
                      Storyline: {prog ? `${PHASE_LABEL[STORYLINE_PHASES[prog - 1]]} reached` : md.known ? "no phase complete yet" : "not enough information yet"}
                    </div>
                  </div>
                  <div className="text-[11.5px] text-muted-foreground">
                    Events: {mine.length} tracked
                    {confirmed.length > 0 &&
                      ` · ${milestones.filter((x) => x === "occurred").length} occurred · ${milestones.filter((x) => x === "high").length} high likelihood`}
                    {unconfirmedCount > 0 && ` · ${unconfirmedCount} not yet confirmed by evidence`}
                  </div>
                  <div className="flex flex-col gap-[5px] border-t border-[#F3F4F6] pt-2">
                    {m.contrib.slice(0, 2).map((c) => (
                      <div key={c.event.eventId} className="grid items-start gap-1 text-[12px] leading-[1.4] text-[#374151]" style={{ gridTemplateColumns: "14px 1fr" }}>
                        <span className="font-mono" style={{ color: c.score > 0 ? "#B45309" : "#1D4ED8" }}>
                          {c.score > 0 ? "+" : "−"}
                        </span>
                        <span>{trackedById.get(c.event.eventId)?.title ?? "an untitled event"}</span>
                      </div>
                    ))}
                    {!m.contrib.length && (
                      <div className="text-[12px] text-text-3">{md.known ? "No supporting event moved." : "Nothing to report until its events have been tracked longer."}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid items-start gap-4" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,420px),1fr))" }}>
          {/* Tracked events */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-card">
            {sectionHeader(
              "Tracked events",
              "A likelihood changes only when the news scan finds evidence or someone on your team edits it. Every change shows where it came from.",
              <div className="flex flex-wrap gap-1">
                {(["All", "Changed", "Helps target", "Works against"] as const).map((f) => (
                  <Button
                    key={f}
                    variant={filter === f ? "primary" : "ghost"}
                    size="sm"
                    className="px-2.5"
                    aria-pressed={filter === f}
                    onClick={() => {
                      setFilter(f);
                      setTrackedPage(0);
                    }}
                  >
                    {f}
                  </Button>
                ))}
              </div>
            )}
            {focusScenario && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-md bg-[#F9FAFB] px-2.5 py-1.5 text-[12px] text-[#374151]">
                <span className="h-2 w-2 rounded-full" style={{ background: focusScenario.color }} />
                <span>
                  Showing {rows.length} {rows.length === 1 ? "event" : "events"} for <span className="font-semibold">{focusScenario.name}</span>
                </span>
                <button onClick={() => setScenarioFocusId(null)} className="ml-auto font-semibold text-brand-orange700 hover:underline">
                  Clear
                </button>
              </div>
            )}
            <div className="flex flex-col">
              {focusScenario && rows.length === 0 && (
                <div className="py-3 text-[12.5px] text-text-3">
                  No tracked events {filter === "All" ? "are linked to" : `match “${filter}” for`} {focusScenario.name}.
                </div>
              )}
              {pageRows.map(({ row, model }, i) => {
                const last = model.hist[model.hist.length - 1];
                const d = delta(model);
                const good = target ? (helps(row.eventId) ? d > 0 : d < 0) : null;
                const latestScanChange = [...row.history].filter((h) => h.changedBy === "scan").sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
                const latestUserChange = !latestScanChange ? [...row.history].sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0] : null;
                const showStart = !latestScanChange && row.startOrigin && (!latestUserChange || isSeedEntry(latestUserChange));
                const checkedByScan = !!data.eventEvidence[row.eventId]?.checked;
                const selectedForAskAi = store.monitoringAskAiContext?.selectedEvent?.id === row.eventId;
                return (
                  <div
                    key={row.eventId}
                    id={`dc-event-${row.eventId}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectEventForAskAi(row.eventId, row.title)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") selectEventForAskAi(row.eventId, row.title);
                    }}
                    className={cn("grid cursor-pointer gap-x-3.5 gap-y-1.5 rounded-md py-3 transition-colors", i > 0 && "border-t border-[#F3F4F6]")}
                    style={{
                      gridTemplateColumns: "minmax(0,1fr) auto",
                      ...(row.eventId === highlightEventId || selectedForAskAi ? { background: "#FFF7ED", boxShadow: "0 0 0 1px #FED7AA" } : {}),
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13.5px] font-medium text-brand-dark">{row.title}</span>
                        {d !== 0 && good !== null && (
                          <span className="text-[11px] font-semibold" style={{ color: good ? "#047857" : "#B91C1C" }}>
                            {good ? "good for target" : "bad for target"}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-text-3">
                        {row.forceTitle} → {row.pole} · {PHASE_LABEL[row.phase]}
                      </div>
                      {latestScanChange ? (
                        <div className="mt-1.5 text-[12px] leading-[1.45] text-[#4B5563]">
                          “{latestScanChange.cite}” <span className="text-text-3">{latestScanChange.sourceTitle}, {new Date(latestScanChange.observedAt).toLocaleDateString()}</span>
                        </div>
                      ) : showStart && row.startOrigin ? (
                        <div className="mt-1.5 text-[12px] leading-[1.45] text-[#4B5563]">{START_ORIGIN_TEXT[row.startOrigin]}</div>
                      ) : latestUserChange ? (
                        <div className="mt-1.5 text-[12px] leading-[1.45] text-[#4B5563]">
                          {latestUserChange.changedByName ? `Updated by ${latestUserChange.changedByName}.` : "Updated manually."}
                        </div>
                      ) : null}
                      <div className="mt-1.5">
                        <DcScenarioDots scenarioIds={row.supports} targetId={target?.id ?? null} scenarios={scenariosLite} />
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <DcTrend hist={model.hist} checked={checkedByScan} />
                      <DcSpark hist={model.hist} color={d === 0 ? "#9CA3AF" : good === false ? "#EF4444" : good === true ? "#10B981" : "#9CA3AF"} />
                      <span aria-label={`${row.title}: ${LIKELIHOOD_LEVELS[model.hist[0]]} to ${LIKELIHOOD_LEVELS[last]} over 12 weeks`} className="font-mono text-[11px] text-[#374151]">
                        {d ? `${LIKELIHOOD_LEVELS[model.hist[0]]} → ` : ""}
                        {LIKELIHOOD_LEVELS[last]}
                      </span>
                      {!readOnly &&
                        (confirmUntrack === row.eventId ? (
                          <span className="flex items-center gap-1.5 text-[11px]" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => stopTracking(row.eventId)} className="font-semibold text-[#B91C1C]">
                              Stop tracking
                            </button>
                            <button onClick={() => setConfirmUntrack(null)} className="text-text-3">
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmUntrack(row.eventId);
                            }}
                            className="text-[11px] text-text-3 hover:text-[#B91C1C]"
                          >
                            Stop tracking
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <Pager page={trackedPageNow} total={rows.length} pageSize={TRACKED_PAGE_SIZE} onPage={setTrackedPage} noun="events" />
          </div>

          <div className="flex flex-col gap-4">
            {/* Recommended actions */}
            <div className="rounded-xl border border-border bg-card p-5 shadow-card">
              {sectionHeader("Recommended actions", "Created when a threshold is crossed. Accepting one updates your route in Strategy.")}
              <div className="flex flex-col gap-2.5">
                {pending.slice(0, 3).map((a) => (
                  <DcActionCard
                    key={a.id}
                    card={a}
                    status="pending"
                    compact
                    evidenceTitle={evidenceTitleFor(a)}
                    scenario={a.scenario_id ? scenariosLite.find((s) => s.id === a.scenario_id) ?? null : null}
                    onAct={(card, status) => actOnCard(card.id, status, store.user.id || null)}
                  />
                ))}
                {!pending.length && <div className="text-[13px] text-muted-foreground">All actions handled.</div>}
                {pending.length > 3 && (
                  <Button variant="ghost" size="sm" onClick={() => navigate("/strategy")}>
                    +{pending.length - 3} more in Strategy
                  </Button>
                )}
              </div>
            </div>

            {/* New events found */}
            <div className="rounded-xl border border-border bg-card p-5 shadow-card">
              {sectionHeader("New events found", "Developments not yet in your project. Nothing joins until you confirm it.")}
              {unfitDiscoveries.length >= 2 && (
                <div className="mb-2.5 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3">
                  <div className="text-[12.5px] font-semibold text-[#92400E]">Your frame may be missing something</div>
                  <div className="mt-[3px] text-[12.5px] leading-[1.5] text-[#78350F]">
                    {unfitDiscoveries.length} new events fit no existing force. Add the force, then check in the Matrix whether it should become an axis.
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Button variant="ghost" size="sm" className="bg-white" onClick={() => navigate("/signals")}>
                      Add force
                    </Button>
                    <Button variant="ghost" size="sm" className="bg-white" onClick={() => navigate("/matrix")}>
                      Review axes
                    </Button>
                  </div>
                </div>
              )}
              <div className="flex flex-col">
                {inboxPageRows.map((n, i) => {
                  const resolved = n.fits && n.proposed_force_id ? resolveDiscoveryForce(n.proposed_force_id, n.proposed_side) : null;
                  return (
                    <div key={n.id} className={cn("flex flex-col gap-1.5 py-2.5", i > 0 && "border-t border-[#F3F4F6]", n.dc_status === "rejected" && "opacity-50")}>
                      <div className="text-[13px] font-medium leading-[1.4]">{n.title}</div>
                      <div className="text-[11.5px] text-text-3">
                        {n.source_name ?? "Unknown source"} · {new Date(n.found_at).toLocaleDateString()} · {n.likelihood ?? (n.status === "observed" ? "Observed" : "Medium")}
                      </div>
                      {resolved ? (
                        <>
                          <div className="text-[12px] text-[#374151]">
                            Proposed: {resolved.forceTitle} → {resolved.poleText}
                          </div>
                          <DcScenarioDots scenarioIds={n.proposed_scenarios} targetId={target?.id ?? null} scenarios={scenariosLite} />
                        </>
                      ) : (
                        <div className="text-[12px] text-[#92400E]">Fits no force. {n.proposal}</div>
                      )}
                      {n.dc_status === "pending" ? (
                        <div className="flex gap-1.5">
                          {n.fits ? (
                            <Button variant="soft" size="sm" onClick={() => reviewDiscovery(n.id, "confirmed", store.user.id || null)}>
                              Confirm
                            </Button>
                          ) : (
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={async () => {
                                // Creates the event on Signals (no force yet) and opens it there
                                // with "New force from this event" ready to fill in.
                                try {
                                  const eventId = await reviewDiscovery(n.id, "sent_to_signals", store.user.id || null);
                                  navigate(eventId ? `/signals?newForceFor=${eventId}` : "/signals");
                                } catch (err) {
                                  console.error("[monitoring] send to signals failed", err);
                                  toast({ title: "Couldn't send it to Signals. Try again." });
                                }
                              }}
                            >
                              Send to Signals
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" className="border-none" onClick={() => reviewDiscovery(n.id, "rejected", store.user.id || null)}>
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                          <span>{n.dc_status === "confirmed" ? "Added to project and tracked" : n.dc_status === "sent_to_signals" ? "Sent to Signals" : "Rejected"}</span>
                          <Button variant="ghost" size="sm" onClick={() => reviewDiscovery(n.id, "pending", store.user.id || null)}>
                            Undo
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {data.inbox.length === 0 && <div className="text-[13px] text-muted-foreground">Nothing found yet.</div>}
              </div>
              <Pager page={inboxPageNow} total={inboxSorted.length} pageSize={INBOX_PAGE_SIZE} onPage={setInboxPage} noun="new events" />

              {wildcardTracked.length > 0 && <WildcardsRow tracked={wildcardTracked} eventById={eventById} />}
            </div>
          </div>
        </div>

        <AssumptionsCard />

        <TrackEventsPanel projectId={projectId} events={store.events} trackedIds={trackedIds} scenarios={scenariosLite} readOnly={readOnly} onTracked={refresh} />
      </div>
      {briefingOpen && <DcBriefing onClose={() => setBriefingOpen(false)} projectId={projectId} projectName={store.project.name} data={data} scenarios={scenariosLite} />}
    </div>
  );
}

// Collapsed "Wildcards · watched" row (handoff Prompt 2 edge case) — wildcards stay out of
// the main Tracked events list but are still worth a glance at their early sign.
function WildcardsRow({ tracked, eventById }: { tracked: { eventId: string; title: string }[]; eventById: Map<string, { precursor: string | null }> }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="mt-2.5 border-t border-[#F3F4F6] pt-2.5">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-1.5 border-none bg-transparent p-0 text-left font-mono text-[11px] text-text-3">
        <Icons.ArrowRight size={10} className={cn("transition-transform", open && "rotate-90")} />
        Wildcards · watched ({tracked.length})
      </button>
      {open && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {tracked.map((t) => (
            <div key={t.eventId} className="text-[12px] text-[#4B5563]">
              <span className="font-medium">{t.title}</span>
              {eventById.get(t.eventId)?.precursor && <span className="text-text-3"> · Early sign: {eventById.get(t.eventId)?.precursor}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
