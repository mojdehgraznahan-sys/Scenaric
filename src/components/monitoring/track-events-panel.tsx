"use client";

// Monitoring › "Track more events": the project's events that aren't tracked yet, with a way to
// track each one by choosing the future(s) it signals. Until now an event could only become
// tracked through Ask AI's "+ Monitor this event" or the scheduled decision scan's inbox.
// Tracked events are re-scored against the news and count toward the Monitoring step on Home.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/actions/event-monitoring";
import type { EventItem } from "@/lib/types";
import type { ScenarioLite } from "@/components/decision-ui";

/** compute_step_status()'s Monitoring threshold (0062/0065). */
export const MONITORING_STEP_TARGET = 12;
const SHOWN_AT_FIRST = 8;

export function TrackEventsPanel({
  projectId,
  events,
  trackedIds,
  scenarios,
  readOnly,
  onTracked,
}: {
  projectId: string;
  events: EventItem[];
  trackedIds: Set<string>;
  scenarios: ScenarioLite[];
  readOnly: boolean;
  onTracked: () => Promise<void> | void;
}) {
  const [query, setQuery] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);
  const [picked, setPicked] = React.useState<Record<string, string[]>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const untracked = events.filter((e) => !trackedIds.has(e.id));
  const q = query.trim().toLowerCase();
  const matching = q ? untracked.filter((e) => e.title.toLowerCase().includes(q) || e.body.toLowerCase().includes(q)) : untracked;
  const shown = showAll || q ? matching : matching.slice(0, SHOWN_AT_FIRST);
  const trackedCount = trackedIds.size;

  const toggle = (eventId: string, scenarioId: string) =>
    setPicked((p) => {
      const cur = p[eventId] ?? [];
      return { ...p, [eventId]: cur.includes(scenarioId) ? cur.filter((x) => x !== scenarioId) : [...cur, scenarioId] };
    });

  const track = async (eventId: string) => {
    const scenarioIds = picked[eventId] ?? [];
    if (!scenarioIds.length) return;
    setBusyId(eventId);
    setError(null);
    try {
      await trackEvent(projectId, eventId, scenarioIds);
      setPicked((p) => {
        const next = { ...p };
        delete next[eventId];
        return next;
      });
      await onTracked();
    } catch (err) {
      console.error("[monitoring] failed to track event", err);
      setError("Couldn't track that event. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-brand-dark">Track more events</div>
          <div className="mt-0.5 max-w-[640px] text-[12.5px] text-muted-foreground">
            Pick the futures an event would signal, then track it. Tracked events are re-scored against the news, and{" "}
            {MONITORING_STEP_TARGET} of them complete the Monitoring step.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("font-mono text-[11.5px]", trackedCount >= MONITORING_STEP_TARGET ? "text-[#047857]" : "text-text-3")}>
            {Math.min(trackedCount, MONITORING_STEP_TARGET)} of {MONITORING_STEP_TARGET} tracked
            {trackedCount > MONITORING_STEP_TARGET ? ` (${trackedCount} in all)` : ""}
          </span>
          {untracked.length > SHOWN_AT_FIRST && (
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events…"
              aria-label="Search events"
              className="h-8 w-[180px] rounded-md border border-border bg-white px-2.5 text-[12.5px] outline-none focus:border-brand-orange"
            />
          )}
        </div>
      </div>

      {error && <div className="mb-2 text-[12px] text-[#B91C1C]">{error}</div>}

      {untracked.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-border p-4 text-[13px] text-muted-foreground">
          {events.length === 0 ? "This project has no events yet. Add events to your forces on the Signals page." : "Every event in this project is tracked."}
        </div>
      ) : scenarios.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-border p-4 text-[13px] text-muted-foreground">
          Build your four scenarios on the Matrix first: an event is tracked by linking it to the futures it signals.
        </div>
      ) : (
        <div className="flex flex-col">
          {shown.map((e, i) => {
            const chosen = picked[e.id] ?? [];
            return (
              <div key={e.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5", i > 0 && "border-t border-[#F3F4F6]")}>
                <div className="min-w-[220px] flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-medium text-brand-dark">{e.title}</span>
                    {e.wildcard && <span className="rounded bg-[#F3F4F6] px-1.5 py-px text-[10.5px] text-[#6B7280]">Wildcard</span>}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-text-3">
                    {e.status === "observed" ? "Observed" : "Possible"}
                    {e.date ? ` · ${e.date}` : ""}
                  </div>
                </div>
                {!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11.5px] text-text-3">Signals</span>
                    {scenarios.map((s) => {
                      const on = chosen.includes(s.id);
                      const color = s.color ?? "#9CA3AF";
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(e.id, s.id)}
                          className="flex items-center gap-1 rounded-full border px-2 py-[3px] text-[11.5px]"
                          style={{ borderColor: on ? color : "#E5E7EB", background: on ? `${color}14` : "#fff", color: on ? "#1E1B2E" : "#6B7280" }}
                        >
                          <span className="h-[7px] w-[7px] rounded-full" style={{ background: color }} />
                          {s.name}
                        </button>
                      );
                    })}
                    <Button variant={chosen.length ? "primary" : "ghost"} size="sm" disabled={!chosen.length || busyId === e.id} onClick={() => track(e.id)}>
                      {busyId === e.id ? "Tracking…" : "Track"}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
          {!q && !showAll && matching.length > SHOWN_AT_FIRST && (
            <button onClick={() => setShowAll(true)} className="mt-1 self-start text-[12.5px] font-medium text-brand-orange700">
              Show all {matching.length} untracked events
            </button>
          )}
          {q && matching.length === 0 && <div className="py-2 text-[12.5px] text-muted-foreground">No untracked events match “{query}”.</div>}
        </div>
      )}
    </div>
  );
}
