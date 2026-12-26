"use client";

// The event form shared by Storyline's full chain editor (storyline/story-chain.tsx) and the
// Futures card back (futures/chain-card-back.tsx) — add or edit one event in a scenario's chain.
import * as React from "react";
import { Button } from "@/components/ui/button";
import type { ChainEventResult } from "@/lib/actions/ai-futures";

export const INFLUENCE_LABELS: Record<"high" | "some" | "none", string> = { high: "You can shape this", some: "You can nudge this", none: "Outside your control" };

export interface StoryFormInit {
  id: string;
  year: number;
  title: string;
  why: string;
  analog: string;
  forces: string[];
  indicator: string;
  threshold: string;
  influence: "high" | "some" | "none";
  likelihood: number | null;
  impact: number | null;
  createdBy: "ai" | "user";
  links: string[];
  sort: number;
}

export function StoryForm({
  init,
  years,
  suggestions,
  isNew,
  onSave,
  onCancel,
}: {
  init: StoryFormInit;
  years: number[];
  suggestions: ChainEventResult[];
  isNew: boolean;
  onSave: (f: StoryFormInit) => void;
  onCancel: () => void;
}) {
  const [f, setF] = React.useState(init);
  const set = (p: Partial<StoryFormInit>) => setF((prev) => ({ ...prev, ...p }));
  const ok = f.title.trim().length >= 4;
  return (
    <div className="flex flex-col gap-2">
      {isNew && suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5 pb-1.5">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.07em] text-text-3">Suggested for this future</span>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((x) => (
              <button
                key={x.id}
                onClick={() => setF({ ...f, title: x.title, why: x.why, analog: x.analog, forces: x.forces, indicator: x.indicator, threshold: x.threshold, influence: x.influence })}
                className={`rounded-lg border px-2.5 py-[5px] text-left text-xs ${f.title === x.title ? "border-brand-dark bg-[#F3F4F6]" : "border-border bg-white"}`}
              >
                {x.title}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2">
        <select className="rounded-md border border-border px-2 text-sm" value={f.year} onChange={(e) => set({ year: +e.target.value })}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <input className="rounded-md border border-border px-2 py-1.5 text-sm" value={f.title} placeholder="What happens? Short, concrete, observable" onChange={(e) => set({ title: e.target.value })} />
      </div>
      <span className="text-[11.5px] font-medium text-[#6B7280]">Leads to the next event because…</span>
      <textarea className="rounded-md border border-border px-2 py-1.5 text-sm" rows={2} value={f.why} placeholder="Why this has to happen before the next step" onChange={(e) => set({ why: e.target.value })} />
      <span className="text-[11.5px] font-medium text-[#6B7280]">Seen before in</span>
      <input className="rounded-md border border-border px-2 py-1.5 text-sm" value={f.analog} placeholder="A precedent from another industry or region" onChange={(e) => set({ analog: e.target.value })} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2">
        <input
          className="rounded-md border border-border px-2 py-1.5 text-sm"
          value={f.forces.join(", ")}
          placeholder="Forces, comma separated"
          onChange={(e) => set({ forces: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
        />
        <input className="rounded-md border border-border px-2 py-1.5 text-sm" value={f.indicator} placeholder="Early indicator to watch" onChange={(e) => set({ indicator: e.target.value })} />
        <input className="rounded-md border border-border px-2 py-1.5 text-sm" value={f.threshold} placeholder="Counts as happened when…" onChange={(e) => set({ threshold: e.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[11.5px] font-medium text-[#6B7280]">Can you influence it?</span>
        {(["high", "some", "none"] as const).map((k) => (
          <button
            key={k}
            onClick={() => set({ influence: k })}
            className={`rounded-[7px] border px-2.5 py-1 text-xs ${f.influence === k ? "border-brand-dark bg-brand-dark text-white" : "border-border bg-white text-[#374151]"}`}
          >
            {INFLUENCE_LABELS[k]}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5 pt-0.5">
        <Button variant="primary" size="sm" disabled={!ok} onClick={() => onSave(f)}>
          {isNew ? "Add to chain" : "Save event"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** A blank new event for `year`, with a client-side id the server replaces on save. */
export function blankChainEvent(year: number): StoryFormInit {
  return { id: `new-${Date.now()}`, year, title: "", why: "", analog: "", forces: [], indicator: "", threshold: "", influence: "some", likelihood: null, impact: null, createdBy: "user", links: [], sort: 0 };
}
