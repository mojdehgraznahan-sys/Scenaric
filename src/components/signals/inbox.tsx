"use client";

// Signals Library v2 (design/handoff/2026-09-28) — ported from the reference build's
// SLInbox/SLProposals. Events with no linked force sit here, at the top of Signals, and the
// section is hidden when there are none.
//
// Every event has its own two ways out (2026-12-27, beta feedback "no dead end"):
//   * Attach to force: an AI suggestion of the closest existing force + side (one click), or
//     pick one yourself. Works with no AI at all.
//   * New force from this event: opens Add force with an AI draft, and links the event on save.
// "Group into forces" (AI, whole inbox at once) stays as an optional shortcut for a backlog: it
// proposes new forces or attachments into force_proposals for review, never written directly.
import * as React from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip } from "@/components/chip";
import type { EventItem, Signal } from "@/lib/types";
import type { ForceProposalRow, SuggestForceResult } from "@/lib/actions/ai-forces";
import { EventDot } from "./spectrum";
import { slPole } from "./pole";

// Group into forces only earns its place once there's a backlog to sort.
const GROUP_THRESHOLD = 5;

export function Inbox({
  items,
  total,
  signals,
  onOpen,
  onSuggest,
  onAttach,
  onNewForce,
  onGroup,
  grouping,
  children,
}: {
  items: EventItem[];
  total: number;
  signals: Signal[];
  onOpen: (id: string) => void;
  onSuggest: (ev: EventItem) => Promise<SuggestForceResult | null>;
  onAttach: (eventId: string, signalId: string, side: "a" | "b") => Promise<void>;
  onNewForce: (ev: EventItem) => void;
  onGroup: () => void;
  grouping: boolean;
  children?: ReactNode;
}) {
  const [attachingId, setAttachingId] = React.useState<string | null>(null);
  // Hidden when there's nothing waiting: no events and no proposals from a grouping run.
  if (total === 0 && !children) return null;
  const hasForces = signals.length > 0;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[#FED7AA] bg-[#FFFBF5] p-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold">{total > 0 ? `Not tied to a force yet · ${total}` : "Suggested forces to review"}</span>
          {total > 0 && (
            <span className="text-xs text-[#7C2D12]">
              {hasForces ? "Attach each event to a force it pulls on, or make a new force from it." : "Make a force from each event. Once you have forces, you can attach events to them too."}
            </span>
          )}
        </div>
        {total >= GROUP_THRESHOLD && (
          <Button variant="ghost" size="sm" className={cn("ml-auto bg-white", grouping && "animate-pulse")} disabled={grouping} onClick={onGroup}>
            {grouping ? "Grouping…" : "✦ Group them all"}
          </Button>
        )}
      </div>
      {items.length > 0 && (
        <div className="flex flex-col gap-2">
          {items.map((e) => (
            <div key={e.id} className="flex flex-col gap-2 rounded-[10px] border border-border bg-white p-[11px]">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <button onClick={() => onOpen(e.id)} className="flex min-w-[200px] flex-1 flex-col gap-1 border-0 bg-transparent p-0 text-left">
                  <span className="flex items-center gap-2">
                    <Chip category={e.category ?? "Political"} className="px-[7px] py-px text-[10.5px]" />
                    <EventDot ev={e} />
                    {e.date && <span className="font-mono text-[9.5px] tracking-[0.06em] text-text-3">{e.date.toUpperCase()}</span>}
                  </span>
                  <span className="text-[13px] font-semibold leading-[1.35]">{e.title}</span>
                </button>
                <span className="flex flex-wrap gap-1.5">
                  {hasForces && (
                    <Button
                      variant={attachingId === e.id ? "primary" : "soft"}
                      size="sm"
                      aria-expanded={attachingId === e.id}
                      onClick={() => setAttachingId((cur) => (cur === e.id ? null : e.id))}
                    >
                      Attach to force
                    </Button>
                  )}
                  <Button variant={hasForces ? "ghost" : "soft"} size="sm" onClick={() => onNewForce(e)}>
                    New force from this event
                  </Button>
                </span>
              </div>
              {attachingId === e.id && (
                <AttachPanel
                  ev={e}
                  signals={signals}
                  onSuggest={onSuggest}
                  onAttach={async (sigId, side) => {
                    await onAttach(e.id, sigId, side);
                    setAttachingId(null);
                  }}
                  onNewForce={() => {
                    setAttachingId(null);
                    onNewForce(e);
                  }}
                  onClose={() => setAttachingId(null)}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}

// Attach one event: starts from the AI's closest-force suggestion, falls back to picking a force
// by hand whenever there is no suggestion, none fits, or the AI call fails.
function AttachPanel({
  ev,
  signals,
  onSuggest,
  onAttach,
  onNewForce,
  onClose,
}: {
  ev: EventItem;
  signals: Signal[];
  onSuggest: (ev: EventItem) => Promise<SuggestForceResult | null>;
  onAttach: (signalId: string, side: "a" | "b") => Promise<void>;
  onNewForce: () => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = React.useState<"loading" | "suggested" | "none" | "error">("loading");
  const [suggestion, setSuggestion] = React.useState<SuggestForceResult | null>(null);
  const [choosing, setChoosing] = React.useState(false);
  const [sigId, setSigId] = React.useState(signals[0]?.id ?? "");
  const [side, setSide] = React.useState<"a" | "b">("b");
  const [saving, setSaving] = React.useState(false);
  const [attachError, setAttachError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    onSuggest(ev)
      .then((s) => {
        if (!live) return;
        // A suggestion naming a force that isn't in the project counts as no suggestion.
        const valid = s && signals.some((x) => x.id === s.signalId) ? s : null;
        setSuggestion(valid);
        setPhase(valid ? "suggested" : "none");
        if (valid) {
          setSigId(valid.signalId);
          setSide(valid.side);
        }
      })
      .catch((err) => {
        console.error("[signals] force suggestion failed", err);
        if (live) setPhase("error");
      });
    return () => {
      live = false;
    };
    // Once per opened event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id]);

  const attach = async (signalId: string, s: "a" | "b") => {
    setSaving(true);
    setAttachError(null);
    try {
      await onAttach(signalId, s);
    } catch (err) {
      console.error("[signals] attach failed", err);
      setAttachError("Couldn't attach it. Try again.");
      setSaving(false);
    }
  };

  const chosen = signals.find((s) => s.id === sigId);
  const suggested = suggestion ? signals.find((s) => s.id === suggestion.signalId) : undefined;
  const link = "border-0 bg-transparent p-0 text-xs font-medium text-brand-orange hover:underline";

  return (
    <div className="flex flex-col gap-2 rounded-[8px] border border-dashed border-border bg-bg p-2.5 text-[12.5px] leading-[1.45]">
      {!choosing && phase === "loading" && (
        <span className="text-text-3">
          Finding the closest force…{" "}
          <button className={link} onClick={() => setChoosing(true)}>
            Choose one myself
          </button>
        </span>
      )}
      {!choosing && phase === "suggested" && suggested && suggestion && (
        <>
          <span>
            Suggested: <b className="font-semibold">{suggested.title}</b>, toward <b className="font-semibold">{slPole(suggested, suggestion.side)}</b>.{" "}
            <span className="text-muted-foreground">{suggestion.rationale}</span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" disabled={saving} onClick={() => attach(suggestion.signalId, suggestion.side)}>
              {saving ? "Attaching…" : "Attach"}
            </Button>
            <button className={link} onClick={() => setChoosing(true)}>
              Choose another force
            </button>
            <button className={link} onClick={onNewForce}>
              New force instead
            </button>
          </span>
        </>
      )}
      {!choosing && (phase === "none" || phase === "error") && (
        <>
          <span className={phase === "error" ? "text-[#92400E]" : undefined}>
            {phase === "none" ? "None of your forces fits this event closely." : "Couldn't get a suggestion right now."} You can make a new force from it, or pick a force yourself.
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={onNewForce}>
              New force from this event
            </Button>
            <button className={link} onClick={() => setChoosing(true)}>
              Choose a force myself
            </button>
          </span>
        </>
      )}
      {choosing && (
        <>
          <Select value={sigId} onValueChange={setSigId}>
            <SelectTrigger className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {signals.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {chosen && (
            <div className="flex gap-0.5 rounded-md bg-[#F3F4F6] p-0.5">
              {(["a", "b"] as const).map((sd) => (
                <button
                  key={sd}
                  aria-pressed={side === sd}
                  onClick={() => setSide(sd)}
                  className={cn(
                    "flex-1 truncate rounded-md border-0 px-2.5 py-1.5 text-xs font-medium",
                    side === sd ? "bg-white font-semibold text-brand-dark shadow-[0_1px_2px_rgba(15,23,42,0.08)]" : "bg-transparent text-muted-foreground"
                  )}
                >
                  {sd === "a" ? `← ${slPole(chosen, "a")}` : `${slPole(chosen, "b")} →`}
                </button>
              ))}
            </div>
          )}
          <span className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" disabled={!chosen || saving} onClick={() => chosen && attach(chosen.id, side)}>
              {saving ? "Attaching…" : "Attach"}
            </Button>
            <button className={link} onClick={onClose}>
              Cancel
            </button>
          </span>
        </>
      )}
      {attachError && <span className="text-[#B91C1C]">{attachError}</span>}
    </div>
  );
}

export function GroupProposals({
  proposals,
  signals,
  events,
  leftoverEventIds = [],
  workingId,
  onConfirm,
  onDismiss,
}: {
  proposals: ForceProposalRow[];
  signals: Signal[];
  events: EventItem[];
  leftoverEventIds?: string[];
  workingId: string | null;
  onConfirm: (p: ForceProposalRow) => void;
  onDismiss: (p: ForceProposalRow) => void;
}) {
  const evById = (id: string) => events.find((e) => e.id === id);
  const stateLabel = (p: ForceProposalRow, yes: string) =>
    p.status === "dismissed" ? (
      <span className="font-mono text-[10px] text-text-3">DISMISSED</span>
    ) : (
      <span className="font-mono text-[10px] text-[#15803D]">✓ {yes}</span>
    );

  const newForces = proposals.filter((p) => p.kind === "new_force");
  const attach = proposals.filter((p) => p.kind === "attach");

  if (newForces.length === 0 && attach.length === 0 && leftoverEventIds.length === 0) {
    return <div className="border-t border-[#FED7AA] pt-3 text-xs text-[#7C2D12]">Nothing to group.</div>;
  }

  return (
    <div className="flex flex-col gap-2.5 border-t border-[#FED7AA] pt-3">
      {newForces.map((p) => {
        const members = p.member_links;
        const one = members.every((m) => m.side === members[0]?.side);
        return (
          <div key={p.id} className={cn("flex flex-col gap-2.5 rounded-[10px] border border-[#FED7AA] bg-white p-3", p.status === "dismissed" && "opacity-55")}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] text-brand-orange700">PROPOSED FORCE</span>
              {p.category && <Chip category={p.category} className="px-[7px] py-px text-[10.5px]" />}
              {p.source && p.source !== "inbox" && (
                <span
                  className={cn(
                    "rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em]",
                    p.source === "wider_view" ? "bg-[#F5F3FF] text-[#6D28D9]" : p.source === "story" ? "bg-brand-orangeLight text-brand-orange700" : "bg-[#ECFDF5] text-[#065F46]"
                  )}
                >
                  {p.source === "wider_view" ? "Wider view" : p.source === "story" ? "From your story" : "From your Knowledge Base"}
                </span>
              )}
            </div>
            {p.source === "wider_view" && (
              <div className="text-[11.5px] leading-[1.45] text-[#6D28D9]">Not from your answers or sources: something you might be missing. Why it matters is below.</div>
            )}
            <div className="text-[15px] font-semibold leading-[1.3]">{p.title}</div>
            <div className="flex items-center justify-between gap-2.5 text-xs font-semibold">
              <span>← {p.pole_a}</span>
              <span>{p.pole_b} →</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(["a", "b"] as const).map((side) => (
                <div key={side} className="flex flex-col gap-1.5">
                  {members
                    .filter((m) => m.side === side)
                    .map((m) => {
                      const e = evById(m.event_id);
                      return e ? (
                        <span key={m.event_id} className="flex gap-1.5 text-xs leading-[1.35]">
                          <span className="flex pt-[3px]">
                            <EventDot ev={e} />
                          </span>
                          {e.title}
                        </span>
                      ) : null;
                    })}
                </div>
              ))}
            </div>
            <div className="text-xs leading-[1.5] text-muted-foreground">{p.rationale}</div>
            {one && <div className="text-[11.5px] text-[#92400E]">These only pull one way. Once it&apos;s created, use ✦ Suggest on the empty side.</div>}
            {p.status !== "proposed" ? (
              stateLabel(p, "FORCE CREATED")
            ) : (
              <div className="flex gap-1.5">
                <Button variant="primary" size="sm" disabled={workingId === p.id} onClick={() => onConfirm(p)}>
                  Create force
                </Button>
                <Button variant="ghost" size="sm" disabled={workingId === p.id} onClick={() => onDismiss(p)}>
                  Dismiss
                </Button>
              </div>
            )}
          </div>
        );
      })}
      {attach.map((p) => {
        const e = p.event_id ? evById(p.event_id) : undefined;
        const s = p.target_signal_id ? signals.find((x) => x.id === p.target_signal_id) : undefined;
        if (!e || !s || !p.target_side) return null;
        const poleLabel = p.target_side === "a" ? s.poleA : s.poleB;
        return (
          <div key={p.id} className={cn("flex flex-col gap-1.5 rounded-[10px] border border-border bg-white p-3", p.status === "dismissed" && "opacity-55")}>
            <span className="font-mono text-[10px] text-text-3">ATTACH TO EXISTING FORCE</span>
            <span className="text-[13px] font-semibold leading-[1.35]">{e.title}</span>
            <span className="text-xs text-muted-foreground">
              pulls <b className="font-semibold text-brand-dark">{s.title}</b> toward <b className="font-semibold text-brand-dark">{poleLabel}</b>
            </span>
            <span className="text-xs leading-[1.5] text-muted-foreground">{p.rationale}</span>
            {p.status !== "proposed" ? (
              stateLabel(p, "ATTACHED")
            ) : (
              <div className="flex gap-1.5">
                <Button variant="primary" size="sm" disabled={workingId === p.id} onClick={() => onConfirm(p)}>
                  Attach
                </Button>
                <Button variant="ghost" size="sm" disabled={workingId === p.id} onClick={() => onDismiss(p)}>
                  Dismiss
                </Button>
              </div>
            )}
          </div>
        );
      })}
      {leftoverEventIds.length > 0 && (
        <div className="text-xs leading-[1.5] text-[#7C2D12]">
          Couldn&apos;t place: {leftoverEventIds.map((id) => evById(id)?.title).filter(Boolean).join(" · ")}. Use Attach to force or New force from this event on each one above.
        </div>
      )}
    </div>
  );
}

