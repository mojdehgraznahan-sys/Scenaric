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
import { eg, examplesFor } from "@/lib/examples";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Chip } from "@/components/chip";
import { cn } from "@/lib/utils";
import type { SteepCategory } from "@/lib/types";

const STEEP_CATEGORIES: SteepCategory[] = ["Social", "Technology", "Economic", "Ecological", "Political"];

export interface AddForceInput {
  title: string;
  category: SteepCategory;
  poleA: string;
  poleB: string;
  body: string;
  // Set when the force is made from an event: which pole that event pulls toward.
  side?: "a" | "b";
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
}

export function AddForceModal({ open, onOpenChange, onAdd, forEvent = null, onDraft, industry = null }: AddForceModalProps) {
  const example = examplesFor(industry).force;
  const [title, setTitle] = React.useState("");
  const [poleA, setPoleA] = React.useState("");
  const [poleB, setPoleB] = React.useState("");
  const [category, setCategory] = React.useState<SteepCategory>("Political");
  const [body, setBody] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [side, setSide] = React.useState<"a" | "b">("b");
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
    setCategory("Political");
    setBody("");
    setError(null);
    setSide("b");
    setDraftState("idle");
    touchedRef.current = false;
  };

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

  const ok = title.trim().length >= 4 && poleA.trim().length > 0 && poleB.trim().length > 0 && !submitting;

  const submit = async () => {
    if (!ok) return;
    setSubmitting(true);
    setError(null);
    try {
      await onAdd({ title: title.trim(), category, poleA: poleA.trim(), poleB: poleB.trim(), body: body.trim(), ...(forEvent ? { side } : {}) });
      reset();
      onOpenChange(false);
    } catch (err) {
      console.error("[signals] failed to add force", err);
      setError("Couldn't add the force — try again.");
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
      <DialogContent className="max-w-[500px] rounded-2xl p-6">
        <div className="mb-1">
          <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">{forEvent ? "New force from this event" : "Add a force"}</DialogTitle>
          <div className="mt-1 text-[12.5px] text-muted-foreground">
            A force can go two ways over your horizon. Name both, and events will pull toward one or the other.
          </div>
          {forEvent && (
            <div className="mt-2.5 rounded-[8px] border border-border bg-bg px-3 py-2 text-[12.5px] leading-[1.45]">
              <span className="text-text-3">Event: </span>
              <span className="font-medium text-brand-dark">{forEvent.title}</span>
              {draftState === "drafting" && <div className="mt-1 text-text-3">Drafting a force from this event… You can start typing your own.</div>}
              {draftState === "drafted" && <div className="mt-1 text-text-3">The AI drafted this. Check the wording before you save.</div>}
              {draftState === "failed" && <div className="mt-1 text-[#92400E]">Couldn&apos;t draft one. Fill it in yourself.</div>}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="force-title" className="mb-1.5 block text-xs">
              Force
            </Label>
            <Input
              id="force-title"
              autoFocus
              value={title}
              onChange={(e) => {
                touch();
                setTitle(e.target.value);
              }}
              placeholder={eg(example.title)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="force-pole-a" className="mb-1.5 block text-xs">
                ← One way
              </Label>
              <Input id="force-pole-a" value={poleA} onChange={(e) => {
                  touch();
                  setPoleA(e.target.value);
                }} placeholder={eg(example.poleA)} />
            </div>
            <div>
              <Label htmlFor="force-pole-b" className="mb-1.5 block text-xs">
                The other way →
              </Label>
              <Input id="force-pole-b" value={poleB} onChange={(e) => {
                  touch();
                  setPoleB(e.target.value);
                }} placeholder={eg(example.poleB)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STEEP_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  touch();
                  setCategory(c);
                }}
                className={cn("rounded-full border-0 bg-transparent p-0", category === c && "outline outline-2 outline-offset-1 outline-brand-dark")}
              >
                <Chip category={c} />
              </button>
            ))}
          </div>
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
              <div className="flex gap-0.5 rounded-md bg-[#F3F4F6] p-0.5">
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
                      side === sd ? "bg-white font-semibold text-brand-dark shadow-[0_1px_2px_rgba(15,23,42,0.08)]" : "bg-transparent text-muted-foreground"
                    )}
                  >
                    {sd === "a" ? `← ${poleA.trim() || "One way"}` : `${poleB.trim() || "The other way"} →`}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <div className="rounded-[7px] border border-[#FECACA] bg-[#FEF2F2] px-[11px] py-2 text-[12.5px] text-[#EF4444]">{error}</div>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!ok} onClick={submit}>
              {submitting ? "Adding…" : forEvent ? "Create force and link event" : "Add force"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
