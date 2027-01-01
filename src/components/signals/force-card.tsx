"use client";

// Signals Library v2 (design/handoff/2026-09-28) — ported from the reference build's
// SLForceCard/SLDraftRow. Per-side event lists (max 3 shown, "Show N more"), "✦ Suggest"/
// "+ Add" on an empty side, and the tug-of-war Spectrum header.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Chip } from "@/components/chip";
import { Stars } from "@/lib/icons";
import type { EventItem, Signal } from "@/lib/types";
import type { EventProposalRow } from "@/lib/actions/ai-forces";
import { EVENT_BASIS_LABELS, type EventBasis } from "@/lib/event-shape";
import { isPoleOk, arePolesWeak } from "@/lib/poles";
import { slPole } from "./pole";
import { Spectrum, EventRow } from "./spectrum";
import { SourceLink } from "./source-link";
import type { ForceCheck } from "@/lib/force-shape";

// "Is this really a driving force?" (force_checks, 0055) — moved here from the Matrix's old side
// panel (Matrix v4, 2026-12-26), since Signals is where forces are written and edited. Shown only
// for a current, undismissed verdict that isn't "force". "Keep as is" dismisses it until the
// force's wording changes. The fixes (Phase 6 of design/2027-01-01-signals-events-flow) each ask
// which way the event pushes first: "Move it there as an event" (signal-fixes.ts's
// moveSignalUnderAsEvent) and "Use this wording", which keeps the old wording as the signal's
// first event (rewordSignalKeepingEvent) unless the user picks "Just reword it".
function ForceCheckBanner({
  check,
  sigTitle,
  evidenceSignal,
  onUseWording,
  onKeep,
  onMoveUnder,
  onRewordKeeping,
}: {
  check: ForceCheck;
  sigTitle: string;
  /** The signal it reads as evidence for (check.evidenceFor), when it's still on the page. */
  evidenceSignal?: Pick<Signal, "title" | "question" | "poleA" | "poleB">;
  onUseWording?: () => Promise<void>;
  onKeep?: () => Promise<void>;
  /** Phase 6: make it an event under evidenceSignal, pushing toward `side`; this signal goes. */
  onMoveUnder?: (side: "a" | "b") => Promise<void>;
  /** Phase 6: use the proposed wording and keep the old wording as its first event. */
  onRewordKeeping?: (side: "a" | "b") => Promise<void>;
}) {
  const [busy, setBusy] = React.useState(false);
  // Each fix first asks which way the event pushes; nothing guesses it.
  const [step, setStep] = React.useState<null | "move" | "reword">(null);
  const run = (fn?: () => Promise<void>) => async () => {
    if (!fn) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const sideButtons = (poles: { poleA: string; poleB: string }, act: (side: "a" | "b") => Promise<void>) => (
    <span className="flex flex-wrap gap-1.5">
      {(["a", "b"] as const).map((side) => (
        <Button key={side} variant="ghost" size="sm" className="bg-white px-2.5 py-1" disabled={busy} onClick={run(() => act(side))}>
          {side === "a" ? `← ${poles.poleA}` : `${poles.poleB} →`}
        </Button>
      ))}
    </span>
  );

  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-warning-border bg-warning-bg p-2.5 text-xs leading-[1.5] text-warning">
      <span className="text-ui font-semibold">{check.verdict === "event" ? "This reads like an event, not a signal." : "This may not be a signal."}</span>
      <span>{check.reason}</span>

      {step === "move" && evidenceSignal && onMoveUnder ? (
        <>
          <span>
            Which way does it push <b className="font-semibold">{evidenceSignal.question ?? evidenceSignal.title}</b>?
          </span>
          {sideButtons(evidenceSignal, onMoveUnder)}
          <span className="text-muted-foreground">This signal is removed, with its place on the Matrix, and added as an event under that one.</span>
          <Button variant="ghost" size="sm" className="self-start px-2 py-1" disabled={busy} onClick={() => setStep(null)}>
            Cancel
          </Button>
        </>
      ) : step === "reword" && check.proposed && onRewordKeeping ? (
        <>
          <span>
            Keep <b className="font-semibold">&ldquo;{sigTitle}&rdquo;</b> as its first event? Which way does it push?
          </span>
          {sideButtons(check.proposed, onRewordKeeping)}
          <span className="flex flex-wrap gap-1.5">
            {onUseWording && (
              <Button variant="ghost" size="sm" className="px-2.5 py-1" disabled={busy} onClick={run(onUseWording)}>
                Just reword it
              </Button>
            )}
            <Button variant="ghost" size="sm" className="px-2 py-1" disabled={busy} onClick={() => setStep(null)}>
              Cancel
            </Button>
          </span>
        </>
      ) : (
        <>
          {check.evidenceFor && (
            <span>
              It reads as evidence for <b className="font-semibold">{check.evidenceFor}</b>, which you already have. It would do more there, as an event.
            </span>
          )}
          {check.proposed && (
            <div className="flex flex-col gap-0.5 rounded-md border border-warning-border bg-white px-2.5 py-2">
              <span className="text-ui font-semibold text-brand-dark">{check.proposed.title}</span>
              <span className="text-muted-foreground">← {check.proposed.poleA}</span>
              <span className="text-muted-foreground">{check.proposed.poleB} →</span>
            </div>
          )}
          <span className="flex flex-wrap gap-1.5">
            {evidenceSignal && onMoveUnder && (
              <Button variant="primary" size="sm" className="px-2.5 py-1" disabled={busy} onClick={() => setStep("move")}>
                Move it there as an event
              </Button>
            )}
            {check.proposed && (onRewordKeeping || onUseWording) && (
              <Button
                variant={evidenceSignal && onMoveUnder ? "ghost" : "primary"}
                size="sm"
                className="px-2.5 py-1"
                disabled={busy}
                onClick={onRewordKeeping ? () => setStep("reword") : run(onUseWording)}
              >
                Use this wording
              </Button>
            )}
            {onKeep && (
              <Button variant="ghost" size="sm" className="px-2.5 py-1" disabled={busy} onClick={run(onKeep)}>
                Keep as is
              </Button>
            )}
          </span>
        </>
      )}
    </div>
  );
}

// CLAUDE_CODE_MATRIX_POLES_PROMPTS.md — shown in place of the Spectrum header whenever a
// force's poles are too generic/duplicate/title-equal to compare (lib/poles.ts's
// arePolesWeak), so a weak force can be fixed from the Signals Library too, not only the
// Matrix (which has its own copy of this same editor, MXPoleEditor, for its unrelated "mx-*"
// styling system).
function WeakPoleEditor({ sig, onSave }: { sig: Signal; onSave: (poles: [string, string]) => Promise<void> }) {
  const prefill = (pole: string) => (isPoleOk(sig.title, pole) ? pole : "");
  const [a, setA] = React.useState(prefill(sig.poleA));
  const [b, setB] = React.useState(prefill(sig.poleB));
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    setA(prefill(sig.poleA));
    setB(prefill(sig.poleB));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig.id]);
  const ok = isPoleOk(sig.title, a) && isPoleOk(sig.title, b) && a.trim().toLowerCase() !== b.trim().toLowerCase();
  const save = async () => {
    setSaving(true);
    try {
      await onSave([a.trim(), b.trim()]);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-warning-border bg-warning-bg p-2.5">
      <span className="text-[12px] font-semibold text-warning">Which way could this go? Name both ends</span>
      <span className="text-meta leading-[1.45] text-warning">
        A signal can go two ways. Both ends are outcomes you could picture — never &ldquo;Doesn&apos;t happen&rdquo;.
      </span>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-2xs text-warning">← One end</span>
          <Input value={a} onChange={(e) => setA(e.target.value)} placeholder="e.g. Dependence falls fast" className="h-8 text-ui" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-2xs text-warning">Other end →</span>
          <Input value={b} onChange={(e) => setB(e.target.value)} placeholder="e.g. Dependence deepens" className="h-8 text-ui" />
        </label>
      </div>
      <Button variant="primary" size="sm" className="self-start px-2.5 py-1" disabled={!ok || saving} onClick={save}>
        {saving ? "Saving…" : "Save ends"}
      </Button>
    </div>
  );
}

const LIKELIHOOD_BADGE: Record<"Low" | "Medium" | "High", string> = {
  High: "bg-brand-orangeLight text-brand-orange700",
  Medium: "bg-warning-bg text-warning-strong",
  Low: "bg-success-bg text-success",
};

// What each AI-drafted event rests on (event_proposals.basis, 0060) — always shown, so an
// imagined event is never mistaken for evidence.
export const BASIS_BADGE: Record<EventBasis, string> = {
  source: "bg-info-bg text-info",
  knowledge_base: "bg-success-bg text-success",
  story: "bg-brand-orangeLight text-brand-orange700",
  imagined: "bg-[#F5F3FF] text-[#6D28D9]",
};

function DraftRow({ d, onAccept, onDismiss }: { d: EventProposalRow; onAccept: () => void; onDismiss: () => void }) {
  const imagined = d.basis === "imagined";
  return (
    <div className={cn("flex flex-col gap-1.5 rounded-lg border border-dashed p-2.5", imagined ? "border-[#C4B5FD] bg-[#FAF5FF]" : "border-[#FDBA74] bg-[#FFFBF5]")}>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[9px] tracking-[0.06em] text-brand-orange700">AI SUGGESTION{d.window_label ? ` · ${d.window_label.toUpperCase()}` : ""}</span>
        {d.basis && (
          <span className={cn("rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em]", BASIS_BADGE[d.basis])}>
            {EVENT_BASIS_LABELS[d.basis]}
          </span>
        )}
      </span>
      <span className="text-ui font-medium leading-[1.35]">{d.title}</span>
      {imagined && <span className="text-meta leading-[1.4] text-[#6D28D9]">No source: a prompt to think wider.</span>}
      {d.citation_url && <SourceLink url={d.citation_url} title={d.citation_title} />}
      {d.rationale && <span className="text-meta leading-[1.4] text-muted-foreground">{d.rationale}</span>}
      {imagined && d.precursor && <span className="text-meta leading-[1.4] text-muted-foreground">Watch for: {d.precursor}</span>}
      <span className="flex items-center gap-1.5">
        {d.likelihood && <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium", LIKELIHOOD_BADGE[d.likelihood])}>{d.likelihood}</span>}
        <Button variant="primary" size="sm" className="ml-auto px-2.5 py-1" onClick={onAccept}>
          Add
        </Button>
        <Button variant="ghost" size="sm" className="px-2 py-1" onClick={onDismiss} aria-label="Dismiss">
          ✕
        </Button>
      </span>
    </div>
  );
}

export interface ForceCardProps {
  sig: Signal;
  events: EventItem[];
  proposals: EventProposalRow[];
  busySide: "a" | "b" | null;
  onOpen: (eventId: string) => void;
  onAdd: (side: "a" | "b" | null) => void;
  onGenerate: (side: "a" | "b") => void;
  onAcceptProposal: (p: EventProposalRow) => void;
  onDismissProposal: (p: EventProposalRow) => void;
  onMatrix?: () => void;
  onSavePoles: (poles: [string, string]) => Promise<void>;
  /** "✦ Suggest events" for both ends at once (draftEventsForForce) — grounded plus imagined, labelled. */
  onSuggestEvents?: () => void;
  suggestingEvents?: boolean;
  /** A current, undismissed "not a force" verdict, if any (the host filters stale/dismissed). */
  forceCheck?: ForceCheck;
  onUseReframe?: () => Promise<void>;
  onKeepForce?: () => Promise<void>;
  evidenceSignal?: Pick<Signal, "title" | "question" | "poleA" | "poleB">;
  onMoveUnder?: (side: "a" | "b") => Promise<void>;
  onRewordKeeping?: (side: "a" | "b") => Promise<void>;
}

export function ForceCard({ sig, events, proposals, busySide, onOpen, onAdd, onGenerate, onAcceptProposal, onDismissProposal, onMatrix, onSavePoles, onSuggestEvents, suggestingEvents, forceCheck, onUseReframe, onKeepForce, evidenceSignal, onMoveUnder, onRewordKeeping }: ForceCardProps) {
  const [more, setMore] = React.useState(false);
  const mine = events.filter((e) => e.links.some((l) => l.signalId === sig.id));
  const order = (list: EventItem[]) => [...list.filter((e) => e.status === "observed"), ...list.filter((e) => e.status !== "observed")];
  const bySide = (side: "a" | "b") =>
    order(mine.filter((e) => e.links.find((l) => l.signalId === sig.id)?.side === side));
  const sides = { a: bySide("a"), b: bySide("b") };
  const hidden = Math.max(0, sides.a.length - 3) + Math.max(0, sides.b.length - 3);
  const observed = mine.filter((e) => e.status === "observed").length;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-[10px] border border-border bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chip category={sig.category} />
        <span className="flex items-center gap-2">
          <span className="font-mono text-2xs text-text-3">IMPACT</span>
          <Stars value={sig.impact ?? 0} size={11} />
          {sig.uncertainty && (
            <span title="Uncertainty" className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-meta font-medium", LIKELIHOOD_BADGE[sig.uncertainty])}>
              {sig.uncertainty}
            </span>
          )}
        </span>
      </div>
      {/* The question, when it has one (0080), reads more easily than the title for people new
          to the method; the title stays underneath, in small print. */}
      <div className="flex flex-col gap-0.5">
        <div className="text-title-sm font-semibold leading-[1.3] tracking-[-0.01em]" title={sig.body || ""}>
          {sig.question ?? sig.title}
        </div>
        {sig.question && <div className="text-meta text-text-3">{sig.title}</div>}
      </div>
      {forceCheck && (
        <ForceCheckBanner
          check={forceCheck}
          sigTitle={sig.title}
          evidenceSignal={evidenceSignal}
          onUseWording={onUseReframe}
          onKeep={onKeepForce}
          onMoveUnder={onMoveUnder}
          onRewordKeeping={onRewordKeeping}
        />
      )}
      {arePolesWeak(sig.title, [sig.poleA, sig.poleB]) ? <WeakPoleEditor sig={sig} onSave={onSavePoles} /> : <Spectrum sig={sig} a={sides.a} b={sides.b} onOpen={onOpen} />}
      <div className="grid grid-cols-2 gap-2.5">
        {(["a", "b"] as const).map((side) => {
          const list = sides[side];
          const shown = more ? list : list.slice(0, 3);
          const ds = proposals.filter((p) => p.side === side);
          return (
            <div key={side} className="flex min-w-0 flex-col gap-1">
              {shown.map((e) => (
                <EventRow key={e.id} ev={e} onOpen={onOpen} />
              ))}
              {ds.map((d) => (
                <DraftRow key={d.id} d={d} onAccept={() => onAcceptProposal(d)} onDismiss={() => onDismissProposal(d)} />
              ))}
              {list.length === 0 && ds.length === 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-2.5">
                  <span className="text-meta leading-[1.45] text-muted-foreground">
                    Nothing pulling toward <b className="font-semibold text-brand-dark">{slPole(sig, side)}</b> yet.
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <Button
                      variant="soft"
                      size="sm"
                      className={cn("px-2.5 py-1", busySide === side && "animate-pulse")}
                      disabled={busySide === side}
                      onClick={() => onGenerate(side)}
                    >
                      {busySide === side ? "Thinking…" : "✦ Suggest"}
                    </Button>
                    <Button variant="ghost" size="sm" className="px-2.5 py-1" onClick={() => onAdd(side)}>
                      + Add
                    </Button>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {hidden > 0 && (
        <button onClick={() => setMore((m) => !m)} className="self-start border-0 bg-transparent p-0 text-xs font-medium text-brand-orange hover:underline">
          {more ? "Show fewer" : `Show ${hidden} more`}
        </button>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
        <span className="text-meta text-muted-foreground">
          {mine.length} {mine.length === 1 ? "event" : "events"}
          {observed ? ` · ${observed} happened` : ""}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {onSuggestEvents && !arePolesWeak(sig.title, [sig.poleA, sig.poleB]) && (
            <Button
              variant="soft"
              size="sm"
              className={cn("px-2.5 py-1", suggestingEvents && "animate-pulse")}
              disabled={suggestingEvents}
              title="Draft events toward both ends: grounded in your story or Knowledge Base, plus one imagined idea per end"
              onClick={onSuggestEvents}
            >
              {suggestingEvents ? "Thinking…" : "✦ Suggest events"}
            </Button>
          )}
          <Button variant="ghost" size="sm" className="px-2.5 py-1" onClick={() => onAdd(null)}>
            + Add event
          </Button>
          {onMatrix && (
            <button onClick={onMatrix} className="border-0 bg-transparent p-0 text-xs font-medium text-brand-orange hover:underline">
              Place on matrix →
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
