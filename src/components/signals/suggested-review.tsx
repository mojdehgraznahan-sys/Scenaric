"use client";

// "Here's what could shape your future" — the review of AI-suggested signals
// (design/2027-01-01-signals-events-flow Phase 3, "lead with events").
//
// People new to the method judge concrete things that could happen far more easily than abstract
// variables. So each suggested signal is shown as a plain question, with the events the AI drafted
// under each of its two answers, BEFORE the user decides anything. They keep or remove whole cards
// (or keep them all), and can remove single events first. Keeping a card creates the signal and
// its remaining events in one step (keepSuggestedSignals). Everything stays labelled with where it
// came from; nothing is saved as a real signal or event until the user keeps it.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/chip";
import type { EventProposalRow, ForceProposalRow } from "@/lib/actions/ai-forces";
import { EVENT_BASIS_LABELS } from "@/lib/event-shape";
import { BASIS_BADGE } from "./force-card";
import { SourceLink } from "./source-link";

export type DraftState = "drafting" | "failed";

const SOURCE_BADGE: Record<string, { label: string; className: string }> = {
  story: { label: "From your story", className: "bg-brand-orangeLight text-brand-orange700" },
  knowledge_base: { label: "From your Knowledge Base", className: "bg-success-bg text-success" },
  research: { label: "From research", className: "bg-info-bg text-info" },
  wider_view: { label: "Wider view", className: "bg-[#F5F3FF] text-[#6D28D9]" },
};

// Older Knowledge Base suggestions (before `source`, 0060) are told apart by their insights.
function sourceOf(p: ForceProposalRow): string | null {
  return p.source ?? (p.grounded_insight_ids.length > 0 ? "knowledge_base" : null);
}

export function SuggestedReview({
  proposals,
  events,
  drafting,
  horizon,
  readOnly,
  keepingIds,
  onKeep,
  onRemove,
  onRemoveEvent,
}: {
  proposals: ForceProposalRow[];
  /** Event suggestions that belong to these suggested signals (force_proposal_id). */
  events: EventProposalRow[];
  drafting: Record<string, DraftState>;
  horizon: string | null;
  readOnly: boolean;
  keepingIds: Set<string>;
  onKeep: (ids: string[]) => void;
  onRemove: (p: ForceProposalRow) => void;
  onRemoveEvent: (e: EventProposalRow) => void;
}) {
  if (proposals.length === 0) return null;
  const stillDrafting = proposals.filter((p) => drafting[p.id] === "drafting").length;
  const keepable = proposals.filter((p) => !keepingIds.has(p.id)).map((p) => p.id);
  const keepingAll = keepable.length === 0;

  return (
    <section aria-label="Suggested signals" className="flex flex-col gap-3 rounded-xl border border-brand-orange100 bg-[#FFFBF5] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-title-sm font-semibold tracking-[-0.01em] text-brand-dark">Here&apos;s what could shape your future</h2>
          <p className="mt-1 max-w-[680px] text-ui leading-[1.5] text-muted-foreground">
            Each signal is a question that could go two ways {horizon ? `over the next ${horizon}` : "by your horizon"}. Under each answer are things that could
            happen. Keep what matters to you. You can change or remove anything later.
          </p>
          {stillDrafting > 0 && (
            <p role="status" className="mt-1.5 animate-pulse text-xs text-brand-orange700">
              Finding what could happen… {proposals.length - stillDrafting} of {proposals.length} ready
            </p>
          )}
        </div>
        {!readOnly && proposals.length > 1 && (
          <Button variant="primary" size="sm" className="flex-shrink-0" disabled={stillDrafting > 0 || keepingAll} onClick={() => onKeep(keepable)}>
            {keepingAll ? "Keeping…" : `Keep all ${keepable.length}`}
          </Button>
        )}
      </div>

      {proposals.map((p) => (
        <SuggestionCard
          key={p.id}
          p={p}
          events={events.filter((e) => e.force_proposal_id === p.id)}
          state={drafting[p.id]}
          readOnly={readOnly}
          keeping={keepingIds.has(p.id)}
          onKeep={() => onKeep([p.id])}
          onRemove={() => onRemove(p)}
          onRemoveEvent={onRemoveEvent}
        />
      ))}
    </section>
  );
}

function SuggestionCard({
  p,
  events,
  state,
  readOnly,
  keeping,
  onKeep,
  onRemove,
  onRemoveEvent,
}: {
  p: ForceProposalRow;
  events: EventProposalRow[];
  state: DraftState | undefined;
  readOnly: boolean;
  keeping: boolean;
  onKeep: () => void;
  onRemove: () => void;
  onRemoveEvent: (e: EventProposalRow) => void;
}) {
  const source = sourceOf(p);
  const badge = source ? SOURCE_BADGE[source] : undefined;
  // Events drafted before the review (0080). Without that (older suggestions, or before the
  // migration), they're drafted once the signal is kept, as before.
  const drafted = !!p.events_drafted_at;

  return (
    <div className={cn("flex flex-col gap-3 rounded-[10px] border border-border bg-white p-4 shadow-card", keeping && "opacity-60")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-title-sm font-semibold leading-[1.3] tracking-[-0.01em] text-brand-dark">{p.question ?? p.title}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {badge && <span className={cn("rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em]", badge.className)}>{badge.label}</span>}
            {p.category && <Chip category={p.category} className="px-[7px] py-px text-2xs" />}
            {p.question && <span className="text-meta text-text-3">{p.title}</span>}
          </div>
        </div>
        {!readOnly && (
          <div className="flex flex-shrink-0 gap-1.5">
            <Button variant="primary" size="sm" disabled={keeping || state === "drafting"} onClick={onKeep}>
              {keeping ? "Keeping…" : "Keep"}
            </Button>
            <Button variant="ghost" size="sm" disabled={keeping} onClick={onRemove}>
              Remove
            </Button>
          </div>
        )}
      </div>

      {p.rationale && <div className="text-meta leading-[1.45] text-muted-foreground">{p.rationale}</div>}
      {source === "wider_view" && (
        <div className="text-meta leading-[1.45] text-[#6D28D9]">Not from your answers or sources: something you might be missing.</div>
      )}
      {p.citation_url && <SourceLink url={p.citation_url} title={p.citation_title} />}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {(["a", "b"] as const).map((side) => {
          const list = events.filter((e) => e.side === side);
          return (
            <div key={side} className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-subtle p-2.5">
              <div className="text-xs font-semibold text-text-1">{side === "a" ? `← ${p.pole_a ?? ""}` : `${p.pole_b ?? ""} →`}</div>
              {state === "drafting" ? (
                <div className="animate-pulse text-xs text-text-3">Finding things that could happen…</div>
              ) : state === "failed" ? (
                <div className="text-xs text-text-3">Couldn&apos;t find events just now. They&apos;ll be suggested after you keep this signal.</div>
              ) : !drafted ? (
                <div className="text-xs text-text-3">Events are suggested once you keep this signal.</div>
              ) : list.length === 0 ? (
                <div className="text-xs text-text-3">Nothing found toward this answer yet.</div>
              ) : (
                list.map((e) => <EventSuggestion key={e.id} e={e} readOnly={readOnly || keeping} onRemove={() => onRemoveEvent(e)} />)
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventSuggestion({ e, readOnly, onRemove }: { e: EventProposalRow; readOnly: boolean; onRemove: () => void }) {
  const imagined = e.basis === "imagined";
  return (
    <div className={cn("flex items-start gap-2 rounded-md border bg-white px-2.5 py-2", imagined ? "border-[#DDD6FE]" : "border-border")}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-ui font-medium leading-[1.35] text-brand-dark" title={e.rationale ?? undefined}>
          {imagined && <span aria-hidden>💡 </span>}
          {e.title}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {e.basis && (
            <span className={cn("rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em]", BASIS_BADGE[e.basis])}>
              {imagined ? "AI idea" : EVENT_BASIS_LABELS[e.basis]}
            </span>
          )}
          {e.window_label && <span className="font-mono text-2xs text-text-3">{e.window_label}</span>}
        </span>
        {imagined && e.rationale && <span className="text-meta leading-[1.4] text-[#6D28D9]">{e.rationale}</span>}
        {e.citation_url && <SourceLink url={e.citation_url} title={e.citation_title} />}
      </div>
      {!readOnly && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove "${e.title}"`}
          className="flex-shrink-0 rounded border-0 bg-transparent px-1 text-sm leading-none text-text-3 hover:text-danger"
        >
          ✕
        </button>
      )}
    </div>
  );
}
