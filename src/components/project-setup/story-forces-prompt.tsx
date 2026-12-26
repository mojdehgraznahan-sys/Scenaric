"use client";

// "Your story has changed. Find what it adds to your forces" (2026-12-26). Shown when the team's
// story is newer than the last time forces were suggested from it (getStoryForcesStatus, 0069),
// so an updated story makes its way into Signals the same way it does at the end of onboarding.
//
//   variant "card": under the story in Settings › Project; runs the suggestion, then opens Signals.
//   variant "line": one line at the top of Signals; the host runs its own suggestion handler.
//
// Only ever ADDS suggestions to review (suggestForces skips forces the project already has);
// nothing is changed or removed.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { getStoryForcesStatus, type StoryForcesStatus } from "@/lib/actions/ai-suggest-forces";

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");

/** Loads the status; `bump` re-checks (after a save, or after suggestions ran). */
export function useStoryForcesStatus(projectId: string | null, bump: unknown): StoryForcesStatus | null {
  const [status, setStatus] = React.useState<StoryForcesStatus | null>(null);
  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    getStoryForcesStatus(projectId)
      .then((s) => {
        if (!cancelled) setStatus(s);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, bump]);
  return status;
}

export function StoryForcesPrompt({
  status,
  variant,
  busy,
  onFind,
}: {
  status: StoryForcesStatus | null;
  variant: "card" | "line";
  busy: boolean;
  onFind: () => void;
}) {
  if (!status?.available || !status.needed) return null;
  const headline = status.neverSuggested ? "Your story hasn't been turned into forces yet." : `Your story changed on ${dateOf(status.storyUpdatedAt)}.`;
  const label = busy ? "Finding…" : variant === "card" ? "Find what could shape my future" : "Find what's new";

  if (variant === "line") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-brand-orange100 bg-brand-orangeLight px-3.5 py-2.5 text-[13px] text-brand-orange700">
        <span>
          <b className="font-semibold">{headline}</b> The AI can suggest forces from what&apos;s new. You review each one; nothing you have changes.
        </span>
        <Button variant="primary" size="sm" disabled={busy} onClick={onFind}>
          {busy ? <Icons.Loader size={12} className="animate-spin" /> : <Icons.Sparkle size={12} stroke="#fff" />} {label}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-brand-orange100 bg-brand-orangeLight p-4">
      <span className="text-[14px] font-semibold text-brand-orange700">{headline}</span>
      <span className="text-[12.5px] leading-[1.5] text-brand-orange700">
        The AI picks out the big unknowns your story now raises, and adds them on Signals as suggestions for you to review. Nothing you already have changes.
      </span>
      <Button variant="primary" size="sm" className="self-start" disabled={busy} onClick={onFind}>
        {busy ? <Icons.Loader size={12} className="animate-spin" /> : <Icons.Sparkle size={12} stroke="#fff" />} {label}
      </Button>
    </div>
  );
}
