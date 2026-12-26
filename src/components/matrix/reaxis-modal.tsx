"use client";

// "Change axes" (Matrix v4, 2026-12-26) — replaces the ported prototype, which saved nothing: it
// renamed the futures in browser state only, showed a "signal migration" whose confidence was a
// hash of the ids, and a hard-coded "9 signals · 12 links".
//
// What it does now, for real:
//   1. Pick the new two from every force in "Shapes your futures" (top-right). A force from an
//      earlier version (unconfirmed, dashed) is confirmed where it sits when picked.
//   2. The pair must pass the same AI independence check the first build needs
//      (checkAxisIndependence); then the AI previews the four new futures (reaxisPreview).
//   3. Apply: build four new futures from the pair (store.buildScenarios — it writes the new
//      active `axes` row itself), THEN archive the current four. Build first, so a failed build
//      changes nothing; nothing is ever deleted.
//
// Archived futures keep their stories and links but every page hides them — there is no "Past
// futures" view yet, so the copy says exactly that rather than promising one.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Icons } from "@/lib/icons";
import { useStore } from "@/lib/store";
import type { Navigate } from "@/lib/use-navigate";
import type { Quadrant } from "@/lib/types";
import { checkAxisIndependence, type IndependenceResult } from "@/lib/actions/ai-matrix";
import { reaxisPreview, type ScenarioLogic } from "@/lib/actions/ai-scenarios";
import { axisMeta } from "./axis-data";
import { mxQuadrantOf } from "@/lib/matrix-v3-mapping";

const ORDER: Quadrant[] = ["TL", "TR", "BL", "BR"];

type Phase = "pick" | "applying" | "archive-failed";

export function ReAxisModal({
  open,
  onClose,
  navigate,
  builtAxes,
  replaceId,
}: {
  open: boolean;
  onClose: () => void;
  navigate: Navigate;
  /** The axes the current futures were built on (page-matrix.tsx's builtAxisIds). */
  builtAxes?: string[] | null;
  /** Opened from a locked circle's "swap it out": start with that one unpicked. */
  replaceId?: string | null;
}) {
  const store = useStore();
  const signals = store.signals;
  const current = React.useMemo(() => (builtAxes && builtAxes.length === 2 ? builtAxes : store.scenarioAxisIds), [builtAxes, store.scenarioAxisIds]);

  const [picked, setPicked] = React.useState<string[]>([]);
  const [independence, setIndependence] = React.useState<IndependenceResult | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [preview, setPreview] = React.useState<ScenarioLogic[] | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>("pick");
  const [error, setError] = React.useState<string | null>(null);
  // What the apply is doing right now, shown while it runs (the build is a long AI call).
  const [progress, setProgress] = React.useState<"confirming" | "building" | "tidying" | null>(null);
  const oldIdsRef = React.useRef<string[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setPicked(replaceId ? current.filter((id) => id !== replaceId) : [...current]);
    setIndependence(null);
    setPreview(null);
    setPhase("pick");
    setError(null);
    setProgress(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase !== "applying") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, phase]);

  // Every force in the top-right corner, confirmed or not, axes first.
  const placementBy = React.useMemo(() => new Map(store.matrixPlacements.map((p) => [p.signalId, p])), [store.matrixPlacements]);
  const candidates = React.useMemo(() => {
    const list = signals.filter((s) => {
      const p = placementBy.get(s.id);
      return p && mxQuadrantOf(p) === "critical";
    });
    return [...list.filter((s) => current.includes(s.id)), ...list.filter((s) => !current.includes(s.id))];
  }, [signals, placementBy, current]);

  const samePair = picked.length === 2 && current.length === 2 && picked.every((id) => current.includes(id));
  const ready = picked.length === 2 && !samePair;
  const pairKey = ready ? picked.join("|") : "";

  // Independence, then the preview, for each new pair. Stale answers for an old pair are dropped.
  React.useEffect(() => {
    setIndependence(null);
    setPreview(null);
    if (!open || !ready || !store.activeProjectId) return;
    const projectId = store.activeProjectId;
    const [a, b] = picked;
    let cancelled = false;
    setChecking(true);
    checkAxisIndependence({ projectId, axisASignalId: a, axisBSignalId: b })
      .then(async (result) => {
        if (cancelled) return;
        setIndependence(result);
        setChecking(false);
        if (result.state !== "independent") return;
        setPreviewing(true);
        const ma = axisMeta(signals.find((s) => s.id === a));
        const mb = axisMeta(signals.find((s) => s.id === b));
        try {
          const r = await reaxisPreview({
            projectId,
            axisA: { signalId: a, label: ma.axis, polePos: ma.pos, poleNeg: ma.neg },
            axisB: { signalId: b, label: mb.axis, polePos: mb.pos, poleNeg: mb.neg },
          });
          if (!cancelled) setPreview(r.scenarios);
        } catch (err) {
          console.error("[reaxis] preview failed", err);
        } finally {
          if (!cancelled) setPreviewing(false);
        }
      })
      .catch((err) => {
        console.error("[reaxis] independence check failed", err);
        if (!cancelled) {
          setChecking(false);
          setError("Couldn't check these two. Try again in a moment.");
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pairKey, store.activeProjectId]);

  const toggle = (id: string) => {
    setError(null);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 2 ? [...p, id] : [p[1], id]));
  };

  const archiveOld = async () => {
    for (const id of oldIdsRef.current) await store.archiveScenario(id, true);
  };

  const apply = async () => {
    if (!ready || independence?.state !== "independent" || !store.activeProjectId) return;
    const projectId = store.activeProjectId;
    setPhase("applying");
    setError(null);
    setProgress("confirming");
    oldIdsRef.current = (store.scenarios || []).filter((s) => !s.archived).map((s) => s.id);
    try {
      // A force from an earlier version is confirmed where it sits (right of centre: "could go either way").
      for (const id of picked) {
        const p = placementBy.get(id);
        if (p && !p.confirmed) await store.setMatrixPlacementDrag(projectId, id, p.x, p.y, null);
      }
      setProgress("building");
      const [a, b] = picked;
      const ma = axisMeta(signals.find((s) => s.id === a));
      const mb = axisMeta(signals.find((s) => s.id === b));
      const requestedNames: Partial<Record<Quadrant, string>> = {};
      for (const s of preview ?? []) requestedNames[s.quadrant as Quadrant] = s.name;
      await store.buildScenarios({
        projectId,
        axisA: { signalId: a, label: ma.axis, polePos: ma.pos, poleNeg: ma.neg },
        axisB: { signalId: b, label: mb.axis, polePos: mb.pos, poleNeg: mb.neg },
        independenceState: independence.state,
        independenceRationale: independence.rationale,
        requestedNames,
      });
    } catch (err) {
      console.error("[reaxis] build failed", err);
      setPhase("pick");
      setProgress(null);
      setError("Couldn't build the new futures. Nothing has changed. Try again.");
      return;
    }
    setProgress("tidying");
    try {
      await archiveOld();
    } catch (err) {
      console.error("[reaxis] archiving the old futures failed", err);
      setPhase("archive-failed");
      setProgress(null);
      return;
    }
    setProgress(null);
    onClose();
    navigate("/futures");
  };

  if (!open) return null;
  const title = (id: string) => signals.find((s) => s.id === id)?.title ?? "—";
  const busy = phase === "applying";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Change the two that shape your futures"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fade-in fixed inset-0 z-[1000] flex items-center justify-center bg-[rgba(30,27,46,0.40)] p-6 backdrop-blur-[4px]"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="slide-up relative flex max-h-[calc(100vh-48px)] w-full max-w-[760px] flex-col gap-4 overflow-y-auto rounded-xl bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.25),0_8px_24px_rgba(15,23,42,0.12)]"
      >
        <button
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border-0 bg-transparent text-muted-foreground hover:bg-bg disabled:opacity-40"
        >
          ×
        </button>
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.01em] text-brand-dark">Change the two that shape your futures</h2>
          <p className="mt-1 text-[13.5px] leading-[1.5] text-muted-foreground">
            Pick two forces from the top-right corner of the grid. Your four futures will be rebuilt from them.
          </p>
        </div>

        {busy ? (
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 rounded-lg border border-border bg-[#FAFAF9] px-6 py-10 text-center">
            <Icons.Loader size={28} className="animate-spin text-brand-orange" />
            <div className="flex flex-col gap-1">
              <div className="text-[15px] font-semibold text-brand-dark">
                {progress === "tidying" ? "Putting your previous futures away…" : "The AI is building your four new futures…"}
              </div>
              <div className="text-[12.5px] leading-[1.5] text-muted-foreground">
                {title(picked[0])} <span className="text-text-3">×</span> {title(picked[1])}
              </div>
              <div className="mt-1 text-[12px] text-muted-foreground">This usually takes about a minute. Please keep this open.</div>
            </div>
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-left text-[12.5px]">
              {(
                [
                  ["confirming", "Checking your two forces"],
                  ["building", "Writing the four futures"],
                  ["tidying", "Putting the previous four away"],
                ] as const
              ).map(([key, label], i, all) => {
                const at = all.findIndex(([k]) => k === progress);
                const done = i < at;
                const now = i === at;
                return (
                  <li key={key} className={cn("flex items-center gap-2", done ? "text-[#047857]" : now ? "font-medium text-brand-dark" : "text-text-3")}>
                    <span className="flex w-4 justify-center">{done ? "✓" : now ? <Icons.Loader size={12} className="animate-spin" /> : "·"}</span>
                    {label}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : phase === "archive-failed" ? (
          <div className="flex flex-col gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[13px] leading-[1.5] text-[#92400E]">
            <span>Your new futures are built, but the previous four couldn&apos;t be put away, so both sets are showing.</span>
            <div className="flex gap-2">
              <button
                className="rounded-lg bg-brand-orange px-3 py-2 text-[12.5px] font-medium text-white"
                onClick={() =>
                  archiveOld()
                    .then(() => {
                      onClose();
                      navigate("/futures");
                    })
                    .catch(() => setError("Still couldn't. Try again in a moment."))
                }
              >
                Try again
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.06em] text-text-3">
                Shapes your futures · {picked.length} of 2 picked
              </div>
              {candidates.length < 2 ? (
                <p className="text-[13px] text-muted-foreground">
                  Fewer than two forces are in the top-right corner. Close this, drag at least two there, then come back.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {candidates.map((s) => {
                    const on = picked.includes(s.id);
                    const isCurrent = current.includes(s.id);
                    const old = placementBy.get(s.id)?.confirmed === false;
                    return (
                      <button
                        key={s.id}
                        onClick={() => toggle(s.id)}
                        disabled={busy}
                        aria-pressed={on}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                          on ? "border-brand-dark bg-[#FAFAF9]" : "border-border bg-white hover:bg-[#FAFAF9]"
                        )}
                      >
                        <span
                          className={cn("mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border text-[10px]", on ? "border-brand-dark bg-brand-dark text-white" : "border-[#D1D5DB]")}
                          aria-hidden
                        >
                          {on ? "✓" : ""}
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-[13.5px] font-medium leading-[1.35] text-brand-dark">
                            {s.title}
                            {isCurrent && <span className="ml-2 rounded-full bg-bg px-[7px] py-px font-mono text-[9.5px] uppercase text-muted-foreground">Current</span>}
                          </span>
                          <span className="text-[12px] text-muted-foreground">
                            ← {s.poleA} · {s.poleB} →
                          </span>
                          {old && <span className="text-[11.5px] text-[#B45309]">From an earlier version. Picking it confirms it where it is.</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {samePair && <p className="text-[12.5px] text-muted-foreground">That&apos;s the pair you already have. Pick a different one.</p>}

            {ready && (
              <div className="flex flex-col gap-2 rounded-lg border border-border p-3.5">
                <div className="text-[13px] font-semibold text-brand-dark">
                  {title(picked[0])} <span className="font-normal text-muted-foreground">×</span> {title(picked[1])}
                </div>
                {checking && (
                  <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <Icons.Loader size={12} className="animate-spin" /> The AI is checking these two are independent…
                  </div>
                )}
                {independence && independence.state !== "independent" && (
                  <div className="text-[12.5px] leading-[1.5] text-[#92400E]">
                    {independence.state === "correlated" ? (
                      <>
                        These two look <b>linked</b>: if they move together, your four futures collapse into two. Pick a different pair.
                      </>
                    ) : (
                      <>
                        There isn&apos;t enough in your Signals yet to tell whether these two move independently. Add more forces in their areas on Signals, or pick a
                        different pair.
                      </>
                    )}
                    {independence.rationale.length > 0 && (
                      <ul className="mt-1 list-disc pl-4">
                        {independence.rationale.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {independence?.state === "independent" && (
                  <>
                    <div className="text-[12px] text-[#047857]">✓ Independent: they can move separately.</div>
                    {previewing && (
                      <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                        <Icons.Loader size={12} className="animate-spin" /> The AI is sketching your four new futures…
                      </div>
                    )}
                    {preview && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {ORDER.map((q) => {
                          const s = preview.find((x) => x.quadrant === q);
                          return s ? (
                            <div key={q} className="rounded-md border border-[#F3F4F6] px-2.5 py-2">
                              <div className="text-[13px] font-medium text-brand-dark">{s.name}</div>
                              <div className="text-[11.5px] leading-[1.4] text-muted-foreground">{s.tagline}</div>
                            </div>
                          ) : null;
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <p className="text-[12.5px] leading-[1.5] text-muted-foreground">
              Your current four futures, their stories and anything linked to them are kept, not deleted, but they&apos;ll no longer show in the app. If Strategy is aimed at
              one of them, you&apos;ll pick a new target there.
            </p>
          </>
        )}

        {error && (
          <div role="alert" className="text-[12.5px] text-[#B91C1C]">
            {error}
          </div>
        )}

        {phase !== "archive-failed" && (
          <div className="flex justify-end gap-2">
            <button onClick={onClose} disabled={busy} className="rounded-lg border border-border bg-white px-3.5 py-2 text-[13px] font-medium text-[#374151] hover:bg-bg disabled:opacity-40">
              Cancel
            </button>
            <button
              onClick={() => void apply()}
              disabled={busy || !ready || independence?.state !== "independent"}
              className="rounded-lg bg-brand-orange px-3.5 py-2 text-[13px] font-medium text-white disabled:opacity-45"
            >
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <Icons.Loader size={13} className="animate-spin" /> Building…
                </span>
              ) : (
                "Rebuild my four futures"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
