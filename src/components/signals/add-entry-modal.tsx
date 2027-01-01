"use client";

// "+ Add" on Signals (design/2027-01-01-signals-events-flow Phase 6). One box for anything the
// user has noticed, or thinks could happen. They don't have to know whether it's a signal or an
// event: the AI sorts it (sortEntry), says why in one sentence, and hands it to the right form,
// the add-event or add-signal pop-up, already filled in. The user can always overrule the call.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { eg, examplesFor } from "@/lib/examples";
import type { Signal } from "@/lib/types";
import type { SortEntryResult } from "@/lib/actions/ai-sort-entry";
import type { AddForcePreset } from "./add-force-modal";
import { slPole } from "./pole";

export interface AsEvent {
  title: string;
  body: string;
  sigId?: string;
  side?: "a" | "b";
}

export function AddEntryModal({
  open,
  onOpenChange,
  signals,
  industry,
  onSort,
  onAsEvent,
  onAsSignal,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  signals: Signal[];
  industry: string | null;
  onSort: (entry: { title: string; body: string }) => Promise<SortEntryResult>;
  onAsEvent: (e: AsEvent) => void;
  onAsSignal: (preset: AddForcePreset) => void;
}) {
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sorting, setSorting] = React.useState(false);
  const [result, setResult] = React.useState<SortEntryResult | null>(null);

  const reset = () => {
    setTitle("");
    setBody("");
    setSorting(false);
    setResult(null);
  };
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) reset();
  };

  const entry = { title: title.trim(), body: body.trim() };
  const sort = async () => {
    if (entry.title.length < 4 || sorting) return;
    setSorting(true);
    setResult(null);
    try {
      setResult(await onSort(entry));
    } catch (err) {
      console.error("[signals] sorting an entry failed", err);
      setResult({ ok: false, error: "Couldn't read that just now. Choose below instead." });
    } finally {
      setSorting(false);
    }
  };

  // Hand off to the right form and close this one.
  const asEvent = (e: AsEvent) => {
    onAsEvent(e);
    close(false);
  };
  const asSignal = (p: AddForcePreset) => {
    onAsSignal(p);
    close(false);
  };

  const matched = result?.ok && result.kind === "event" && result.match ? signals.find((s) => s.id === result.match!.signalId) : undefined;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-[520px] p-6">
        <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">Add what you&apos;ve noticed</DialogTitle>
        <div className="-mt-1 text-ui leading-[1.5] text-muted-foreground">
          Something you&apos;ve seen, or something that could happen. The AI will tell you whether it&apos;s a signal or an event, and where it fits.
        </div>

        <div className="mt-1 flex flex-col gap-3">
          <div>
            <Label htmlFor="entry-title" className="mb-1.5 block text-xs">
              What have you noticed, or what could happen?
            </Label>
            <Input
              id="entry-title"
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setResult(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void sort();
                }
              }}
              placeholder={eg(examplesFor(industry).event)}
            />
          </div>
          <div>
            <Label htmlFor="entry-body" className="mb-1.5 block text-xs">
              More detail <span className="font-normal text-text-3">· optional</span>
            </Label>
            <Textarea id="entry-body" rows={2} value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[56px]" />
          </div>

          {!result && (
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={entry.title.length < 4 || sorting} className={sorting ? "animate-pulse" : undefined} onClick={() => void sort()}>
                {sorting ? "Reading it…" : "Next"}
              </Button>
            </div>
          )}

          {result && (
            <div role="status" className="flex flex-col gap-2.5 rounded-[10px] border border-border bg-subtle p-3.5">
              {!result.ok ? (
                <>
                  <Notice tone="warning">{result.error}</Notice>
                  <ChooseYourself onEvent={() => asEvent(entry)} onSignal={() => asSignal({ title: entry.title, body: entry.body })} />
                </>
              ) : result.kind === "event" ? (
                <>
                  <Verdict label="This is an event" reason={result.reason} />
                  {matched && result.match ? (
                    <div className="text-ui leading-[1.5] text-text-1">
                      It pushes <b className="font-semibold">{matched.question ?? matched.title}</b> toward <b className="font-semibold">{slPole(matched, result.match.side)}</b>.
                      {result.match.rationale && <span className="text-muted-foreground"> {result.match.rationale}</span>}
                    </div>
                  ) : (
                    <div className="text-ui leading-[1.5] text-muted-foreground">None of your signals fits it yet. You can add it now and tie it to a signal later.</div>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => asSignal({ title: entry.title, body: entry.body })}>
                      No, it&apos;s a signal
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => asEvent({ ...entry, ...(result.match ? { sigId: result.match.signalId, side: result.match.side } : {}) })}>
                      Add as an event
                    </Button>
                  </div>
                </>
              ) : result.kind === "signal" ? (
                <>
                  <Verdict label="This is a signal" reason={result.reason} />
                  {result.draft && (
                    <div className="flex flex-col gap-1 rounded-md border border-border bg-white px-3 py-2">
                      <span className="text-ui font-semibold text-brand-dark">{result.draft.question ?? result.draft.title}</span>
                      <span className="flex justify-between gap-3 text-xs text-muted-foreground">
                        <span>← {result.draft.poleA}</span>
                        <span>{result.draft.poleB} →</span>
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => asEvent(entry)}>
                      No, it&apos;s an event
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => asSignal(result.draft ? { ...result.draft } : { title: entry.title, body: entry.body })}>
                      {result.draft ? "Use this" : "Add as a signal"}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Verdict label="Which is it?" reason={result.reason} />
                  <ChooseYourself onEvent={() => asEvent(entry)} onSignal={() => asSignal({ title: entry.title, body: entry.body })} />
                </>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Verdict({ label, reason }: { label: string; reason: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-semibold text-brand-dark">{label}</span>
      {reason && <span className="text-ui leading-[1.5] text-muted-foreground">{reason}</span>}
    </div>
  );
}

// When the AI can't tell (or couldn't answer), one plain question decides it.
function ChooseYourself({ onEvent, onSignal }: { onEvent: () => void; onSignal: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-ui leading-[1.5] text-text-1">Does this happen at a moment in time, or could it go either way over the years?</span>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onEvent}>
          It happens at a moment
        </Button>
        <Button variant="ghost" size="sm" onClick={onSignal}>
          It could go either way
        </Button>
      </div>
    </div>
  );
}
