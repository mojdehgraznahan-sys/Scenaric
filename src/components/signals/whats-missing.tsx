"use client";

// "What are you missing?" (design/2027-01-01-signals-events-flow Phase 5): which of the five areas
// the team's signals cover, and a check the AI runs for empty areas and recent news. Whatever it
// finds goes into the review at the top of Signals ("Here's what could shape your future"), so
// there's one place to keep or remove suggestions.
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/chip";
import { cn } from "@/lib/utils";
import type { SteepCategory } from "@/lib/types";

const AREAS: SteepCategory[] = ["Social", "Technology", "Economic", "Ecological", "Political"];

export function WhatsMissing({
  covered,
  checking,
  note,
  readOnly,
  onCheck,
}: {
  /** Areas with at least one signal or suggested signal. */
  covered: Set<SteepCategory>;
  checking: boolean;
  note: string | null;
  readOnly: boolean;
  onCheck: () => void;
}) {
  const empty = AREAS.filter((a) => !covered.has(a));
  return (
    <section aria-label="What are you missing?" className="flex flex-col gap-2.5 rounded-xl border border-border bg-subtle p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-brand-dark">What are you missing?</div>
          <div className="mt-0.5 max-w-[640px] text-xs leading-[1.5] text-muted-foreground">
            {empty.length > 0
              ? `Nothing on ${listOf(empty.map((a) => a.toLowerCase()))} yet. `
              : "Your signals cover all five areas. "}
            The AI can look for areas you haven&apos;t covered and recent news that points to something new. Anything it finds appears above, for you to keep or remove.
          </div>
        </div>
        {!readOnly && (
          <Button variant="ghost" size="sm" className={cn("flex-shrink-0 bg-white", checking && "animate-pulse")} disabled={checking} onClick={onCheck}>
            {checking ? "Checking…" : "✦ Check what's missing"}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Areas your signals cover">
        {AREAS.map((a) =>
          covered.has(a) ? (
            <Chip key={a} category={a} className="px-[7px] py-px text-2xs">
              ✓ {a}
            </Chip>
          ) : (
            <span key={a} className="inline-flex items-center rounded-full border border-dashed border-border-strong bg-white px-[7px] py-px text-2xs font-medium text-text-3">
              {a}
            </span>
          )
        )}
      </div>
      {checking && (
        <div role="status" className="text-xs text-brand-orange700">
          Looking for gaps and recent news. This takes about a minute.
        </div>
      )}
      {!checking && note && (
        <div role="status" className="text-xs text-text-2">
          {note}
        </div>
      )}
    </section>
  );
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}
