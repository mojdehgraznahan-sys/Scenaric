"use client";

// Signals Library v2 (design/handoff/2026-09-28) — ported from the reference build's
// SLAddForceModal. A force can go two ways over the horizon — both poles are required up
// front; impact/uncertainty are never collected here, the same auto-score-on-create
// fire-and-forget store.createSignal already does for every signal handles it.
//
// With `forEvent` it is "New force from this event" (Signals inbox): it asks `onDraft` for an AI
// draft and fills the form with it (unless the user has started typing), and asks which way the
// event pulls so the event is linked to the new force when it's saved. If drafting fails the
// form stays usable: the user writes the force themselves.
import { SteepPicker } from "./steep-picker";
import { eg, examplesFor } from "@/lib/examples";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { SteepCategory } from "@/lib/types";
import { Notice } from "@/components/ui/notice";


export interface AddForceInput {
  title: string;
  category: SteepCategory;
  poleA: string;
  poleB: string;
  body: string;
  // Set when the force is made from an event: which pole that event pulls toward.
  side?: "a" | "b";
  // The AI's question wording, when the signal came from the "+ Add" box's draft (Phase 6).
  // Dropped as soon as the title or ends are edited, since it may no longer match.
  question?: string | null;
}

/** Filled in by the "+ Add" box when the AI sorted the entry as a signal (Phase 6). */
export interface AddForcePreset {
  title?: string;
  poleA?: string;
  poleB?: string;
  category?: SteepCategory | null;
  body?: string;
  question?: string | null;
}

export interface ForceDraftLike {
  title: string;
  category: SteepCategory;
  poleA: string;
  poleB: string;
  side: "a" | "b";
  body: string;
}

export interface AddForceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (input: AddForceInput) => Promise<void>;
  forEvent?: { id: string; title: string; category: SteepCategory | null } | null;
  onDraft?: (eventId: string) => Promise<ForceDraftLike>;
  // The project's industry: picks the examples in the placeholders (src/lib/examples.ts).
  industry?: string | null;
  preset?: AddForcePreset | null;
}

export function AddForceModal({ open, onOpenChange, onAdd, forEvent = null, onDraft, industry = null, preset = null }: AddForceModalProps) {
  const example = examplesFor(industry).force;
  const [title, setTitle] = React.useState("");
  const [poleA, setPoleA] = React.useState("");
  const [poleB, setPoleB] = React.useState("");
  // No category until the user (or the draft, or the event) picks one.
  const [category, setCategory] = React.useState<SteepCategory | null>(null);
  const [body, setBody] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [side, setSide] = React.useState<"a" | "b">("b");
  const [question, setQuestion] = React.useState<string | null>(null);
  const [draftState, setDraftState] = React.useState<"idle" | "drafting" | "drafted" | "failed">("idle");
  // Once the user types, a draft that arrives late must not overwrite their words.
  const touchedRef = React.useRef(false);
  const touch = () => {
    touchedRef.current = true;
  };

  const reset = () => {
    setTitle("");
    setPoleA("");
    setPoleB("");
    setCategory(null);
    setBody("");
    setError(null);
    setSide("b");
    setQuestion(null);
    setDraftState("idle");
    touchedRef.current = false;
  };

  // The "+ Add" box's draft: filled in once per open.
  React.useEffect(() => {
    if (!open || forEvent || !preset) return;
    setTitle(preset.title ?? "");
    setPoleA(preset.poleA ?? "");
    setPoleB(preset.poleB ?? "");
    setCategory(preset.category ?? null);
    setBody(preset.body ?? "");
    setQuestion(preset.question ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset]);

  const eventId = forEvent?.id ?? null;
  const eventCategory = forEvent?.category ?? null;
  React.useEffect(() => {
    if (!open || !eventId) return;
    touchedRef.current = false;
    if (eventCategory) setCategory(eventCategory);
    if (!onDraft) return;
    let live = true;
    setDraftState("drafting");
    onDraft(eventId)
      .then((d) => {
        if (!live) return;
        setDraftState("drafted");
        if (touchedRef.current) return;
        setTitle(d.title);
        setPoleA(d.poleA);
        setPoleB(d.poleB);
        setCategory(d.category);
        setBody(d.body);
        setSide(d.side);
      })
      .catch((err) => {
        console.error("[signals] failed to draft a force from the event", err);
        if (live) setDraftState("failed");
      });
    return () => {
      live = false;
    };
    // onDraft is a fresh closure each render; the draft is per open + event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eventId]);

  const ok = title.trim().length >= 4 && poleA.trim().length > 0 && poleB.trim().length > 0 && !!category && !submitting;
  const blocker = title.trim().length >= 4 && poleA.trim() && poleB.trim() && !category ? "Pick a category." : null;

  const submit = async () => {
    if (!ok || !category) return;
    setSubmitting(true);
    setError(null);
    try {
      await onAdd({ title: title.trim(), category, poleA: poleA.trim(), poleB: poleB.trim(), body: body.trim(), ...(forEvent ? { side } : { question }) });
      reset();
      onOpenChange(false);
    } catch (err) {
      console.error("[signals] failed to add force", err);
      setError("Couldn't add the signal. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-[500px] p-6">
        <div className="mb-1">
          <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">{forEvent ? "New signal from this event" : "Add a signal"}</DialogTitle>
          <div className="mt-1 text-ui text-muted-foreground">
            A signal can go two ways over your horizon. Name both, and events will pull toward one or the other.
          </div>
          {forEvent && (
            <div className="mt-2.5 rounded-[8px] border border-border bg-bg px-3 py-2 text-ui leading-[1.45]">
              <span className="text-text-3">Event: </span>
              <span className="font-medium text-brand-dark">{forEvent.title}</span>
              {draftState === "drafting" && <div className="mt-1 text-text-3">Drafting a signal from this event… You can start typing your own.</div>}
              {draftState === "drafted" && <div className="mt-1 text-text-3">The AI drafted this. Check the wording before you save.</div>}
              {draftState === "failed" && <div className="mt-1 text-warning">Couldn&apos;t draft one. Fill it in yourself.</div>}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="force-title" className="mb-1.5 block text-xs">
              Signal
            </Label>
            <Input
              id="force-title"
              autoFocus
              value={title}
              onChange={(e) => {
                touch();
                setTitle(e.target.value);
                setQuestion(null);
              }}
              placeholder={eg(example.title)}
            />
            {question && <div className="mt-1.5 text-xs text-muted-foreground">As a question: <span className="font-medium text-brand-dark">{question}</span></div>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="force-pole-a" className="mb-1.5 block text-xs">
                ← One way
              </Label>
              <Input id="force-pole-a" value={poleA} onChange={(e) => {
                  touch();
                  setPoleA(e.target.value);
                  setQuestion(null);
                }} placeholder={eg(example.poleA)} />
            </div>
            <div>
              <Label htmlFor="force-pole-b" className="mb-1.5 block text-xs">
                The other way →
              </Label>
              <Input id="force-pole-b" value={poleB} onChange={(e) => {
                  touch();
                  setPoleB(e.target.value);
                  setQuestion(null);
                }} placeholder={eg(example.poleB)} />
            </div>
          </div>
          <SteepPicker
            value={category}
            label="Signal category"
            onChange={(c) => {
              touch();
              setCategory(c);
            }}
          />
          <div>
            <Label htmlFor="force-body" className="mb-1.5 block text-xs">
              Why it matters <span className="font-normal normal-case text-text-3">· optional</span>
            </Label>
            <Textarea
              id="force-body"
              rows={2}
              value={body}
              onChange={(e) => {
                touch();
                setBody(e.target.value);
              }}
              className="min-h-[60px]"
            />
          </div>
          {forEvent && (
            <div>
              <div className="mb-1.5 text-xs font-medium">This event pulls toward</div>
              <div className="flex gap-0.5 rounded-md bg-hairline p-0.5">
                {(["a", "b"] as const).map((sd) => (
                  <button
                    key={sd}
                    type="button"
                    aria-pressed={side === sd}
                    onClick={() => {
                      touch();
                      setSide(sd);
                    }}
                    className={cn(
                      "flex-1 truncate rounded-md border-0 px-2.5 py-1.5 text-xs font-medium",
                      side === sd ? "bg-white font-semibold text-brand-dark shadow-card" : "bg-transparent text-muted-foreground"
                    )}
                  >
                    {sd === "a" ? `← ${poleA.trim() || "One way"}` : `${poleB.trim() || "The other way"} →`}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex items-center justify-end gap-2">
            {blocker && <span className="mr-auto text-[12px] text-warning">{blocker}</span>}
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!ok} onClick={submit}>
              {submitting ? "Adding…" : forEvent ? "Create signal and link event" : "Add signal"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
