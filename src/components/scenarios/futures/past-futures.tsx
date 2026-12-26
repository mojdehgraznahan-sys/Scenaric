"use client";

// Past futures (2026-12-26): the sets put away by "Change axes", read-only, newest first, each
// with the two forces it was built on and its four futures. One action: bring a set back (the
// current four take its place in Past futures). See actions/past-futures.ts.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { listPastFutures, restorePastFutures, type PastFutureSet } from "@/lib/actions/past-futures";

function errorText(err: unknown, fallback: string): string {
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/internal|fetch/i.test(m) ? m : fallback;
}

/** "Past futures (n)" — loads the count quietly; renders nothing when there are none. */
export function PastFuturesButton({ projectId, onRestored, refreshKey }: { projectId: string; onRestored: () => Promise<void> | void; refreshKey?: unknown }) {
  const [sets, setSets] = React.useState<PastFutureSet[] | null>(null);
  const [open, setOpen] = React.useState(false);

  const load = React.useCallback(() => {
    listPastFutures(projectId)
      .then(setSets)
      .catch((err) => console.error("[futures] couldn't load past futures", err));
  }, [projectId]);
  React.useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (!sets || sets.length === 0) return null;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Past futures ({sets.length})
      </Button>
      {open && (
        <PastFuturesPanel
          projectId={projectId}
          sets={sets}
          onClose={() => setOpen(false)}
          onRestored={async () => {
            setOpen(false);
            await onRestored();
            load();
          }}
        />
      )}
    </>
  );
}

function PastFuturesPanel({ projectId, sets, onClose, onRestored }: { projectId: string; sets: PastFutureSet[]; onClose: () => void; onRestored: () => Promise<void> }) {
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const [restoring, setRestoring] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !restoring) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, restoring]);

  const restore = async (axesId: string) => {
    setRestoring(axesId);
    setError(null);
    try {
      await restorePastFutures(projectId, axesId);
      await onRestored();
    } catch (err) {
      console.error("[futures] restore failed", err);
      setError(errorText(err, "Couldn't bring that set back. Try again."));
      setRestoring(null);
      setConfirming(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Past futures"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !restoring) onClose();
      }}
      className="fade-in fixed inset-0 z-[1000] flex items-center justify-center bg-[rgba(30,27,46,0.40)] p-6 backdrop-blur-[4px]"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="slide-up relative flex max-h-[calc(100vh-48px)] w-full max-w-[820px] flex-col gap-4 overflow-y-auto rounded-xl bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.25),0_8px_24px_rgba(15,23,42,0.12)]"
      >
        <button
          onClick={onClose}
          disabled={!!restoring}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border-0 bg-transparent text-muted-foreground hover:bg-bg disabled:opacity-40"
        >
          ×
        </button>
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.01em] text-brand-dark">Past futures</h2>
          <p className="mt-1 text-[13.5px] leading-[1.5] text-muted-foreground">
            Sets of futures you replaced by changing your axes. They&apos;re kept here with their stories, read-only. You can bring one back at any time.
          </p>
        </div>

        {error && (
          <div role="alert" className="text-[12.5px] text-[#B91C1C]">
            {error}
          </div>
        )}

        {sets.map((set) => {
          const busy = restoring === set.axesId;
          const open = expanded === set.axesId;
          return (
            <section key={set.axesId} className="flex flex-col gap-3 rounded-[12px] border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-text-3">
                    Built {new Date(set.builtAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <span className="text-[14px] font-semibold text-brand-dark">
                    {set.yLabel ?? "A force since deleted"} <span className="font-normal text-muted-foreground">×</span> {set.xLabel ?? "a force since deleted"}
                  </span>
                </div>
                {confirming === set.axesId ? (
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="max-w-[300px] text-right text-[12px] leading-[1.45] text-muted-foreground">
                      Your current four futures will move here, and this set comes back on the Futures page and the Matrix.
                    </span>
                    <span className="flex gap-1.5">
                      <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" disabled={busy} onClick={() => void restore(set.axesId)}>
                        {busy ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Icons.Loader size={12} className="animate-spin" /> Bringing it back…
                          </span>
                        ) : (
                          "Yes, bring it back"
                        )}
                      </Button>
                    </span>
                  </div>
                ) : (
                  <Button
                    variant="soft"
                    size="sm"
                    disabled={!set.restorable || !!restoring}
                    title={set.restorable ? undefined : "One of the two forces this set was built on has been deleted."}
                    onClick={() => setConfirming(set.axesId)}
                  >
                    Bring this set back
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {set.futures.map((f) => (
                  <div key={f.id} className="flex flex-col gap-1 rounded-lg border border-[#F3F4F6] bg-[#FAFAF9] px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: f.color ?? "#9CA3AF" }} />
                      <span className="text-[13px] font-semibold text-brand-dark">{f.name}</span>
                    </span>
                    {f.tagline && <span className="text-[12px] text-muted-foreground">{f.tagline}</span>}
                    {open && (f.summary || f.logic) && (
                      <span className="mt-1 text-[12px] leading-[1.5] text-[#374151]">
                        {f.summary}
                        {f.logic && <span className="mt-1 block text-muted-foreground">{f.logic}</span>}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <button
                className={cn("self-start border-none bg-transparent p-0 text-[12px] font-medium text-brand-orange700 hover:underline")}
                onClick={() => setExpanded(open ? null : set.axesId)}
              >
                {open ? "Hide the stories" : "Show the stories"}
              </button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
