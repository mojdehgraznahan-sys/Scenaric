"use client";

// Build Scenarios modal — first-time scenario creation from the chosen axes.
// Three steps: confirm axes → preview & name → confirm. On commit it writes four
// fresh scenarios (one per quadrant) and routes to the Canvas. Faithful port of
// build-scenarios-modal.jsx; bespoke overlay + dynamic quadrant colors stay inline.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Icons } from "@/lib/icons";
import { useStore } from "@/lib/store";
import type { Navigate } from "@/lib/use-navigate";
import type { Quadrant, SteepCategory } from "@/lib/types";
import { checkAxisIndependence, type IndependenceResult } from "@/lib/actions/ai-matrix";
import { axisMeta } from "./axis-data";
import { mxQuadrantOf } from "@/lib/matrix-v3-mapping";

const QUAD_COLOR: Record<Quadrant, string> = { TL: "#3B82F6", TR: "#10B981", BL: "#EF4444", BR: "#F97316" };
const QUAD_TINT: Record<Quadrant, string> = { TL: "#EFF6FF", TR: "#FFF7ED", BL: "#FEF2F2", BR: "rgba(245,243,255,0.6)" };
const ORDER: Quadrant[] = ["TL", "TR", "BL", "BR"];

const CAT_COLOR: Record<SteepCategory, string> = {
  Social: "#8B5CF6",
  Technology: "#3B82F6",
  Economic: "#10B981",
  Ecological: "#14B8A6",
  Political: "#EF4444",
};

interface FmWindow extends Window {
  FM_toast?: (opts: { message: string; actionText?: string; action?: string; duration?: number }) => void;
}

export function BuildScenariosModal({
  open,
  onClose,
  navigate,
}: {
  open: boolean;
  onClose: () => void;
  navigate: Navigate;
}) {
  const store = useStore();
  const signals = store.signals || store.seed.signals;
  const currentAxes = store.criticalUncertainties || [];

  const [step, setStep] = React.useState(1);
  const [axes, setAxes] = React.useState<string[]>(currentAxes);
  const [changingFor, setChangingFor] = React.useState<number | null>(null);
  // Only names the user types are sent; blank ones are named by the AI from each future's own
  // content (ai-scenarios.ts). This used to pre-fill a random pick from a stock name pool,
  // which then overrode the AI's names.
  const [names, setNames] = React.useState<string[]>([]);
  const [openCanvas, setOpenCanvas] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [building, setBuilding] = React.useState(false);

  const candidates = React.useMemo(
    () => {
      // Matrix v3: axis candidates are forces the team placed in the critical quadrant — the same
      // rule set_axes enforces — not the retired matrix_dots.bucket classification.
      const critical = new Set(store.matrixPlacements.filter((p) => p.confirmed && mxQuadrantOf(p) === "critical").map((p) => p.signalId));
      return signals.filter((s) => critical.has(s.id));
    },
    [store.matrixPlacements, signals]
  ) as typeof signals;

  const sigById = (id: string) => signals.find((s) => s.id === id);
  const a = axisMeta(sigById(axes[0]));
  const b = axisMeta(sigById(axes[1]));


  React.useEffect(() => {
    if (open) {
      setStep(1);
      setAxes(currentAxes);
      setChangingFor(null);
      setNames([]);
      setOpenCanvas(true);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const axesValid = !!axes[0] && !!axes[1] && axes[0] !== axes[1];
  // Independence must have already passed (real AI check, run on the Matrix page as soon as
  // 2 candidates are selected) — mirrors the server-side rejection in buildScenarios itself,
  // so the button reflects the block instead of only surfacing it after a failed call.
  // The independence check for THIS dialog's pair (2026-12-26). It used to come from the Matrix
  // page, which checked the axes saved there, so swapping a force inside this dialog was judged
  // by the old pair's result, and a check still running or failed read as "not independent".
  const [independence, setIndependence] = React.useState<IndependenceResult | null>(null);
  const [checkState, setCheckState] = React.useState<"idle" | "checking" | "failed">("idle");
  const [checkRun, setCheckRun] = React.useState(0);
  const pairKey = axesValid ? `${axes[0]}|${axes[1]}` : "";
  React.useEffect(() => {
    setIndependence(null);
    if (!open || !pairKey || !store.activeProjectId) {
      setCheckState("idle");
      return;
    }
    let cancelled = false;
    setCheckState("checking");
    checkAxisIndependence({ projectId: store.activeProjectId, axisASignalId: axes[0], axisBSignalId: axes[1] })
      .then((r) => {
        if (cancelled) return;
        setIndependence(r);
        setCheckState("idle");
      })
      .catch((err) => {
        console.error("[matrix] independence check failed", err);
        if (!cancelled) setCheckState("failed");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pairKey, store.activeProjectId, checkRun]);
  const canBuild = axesValid && independence?.state === "independent";

  const build = async () => {
    if (!canBuild || !store.activeProjectId) {
      setError(
        !axesValid
          ? "Pick two different forces first."
          : checkState === "checking"
            ? "Still checking these two. One moment."
            : checkState === "failed"
              ? "The check on these two didn't run. Try again."
              : "These two don't move independently, so they can't make four different futures. Pick a different pair."
      );
      return;
    }
    setBuilding(true);
    setError(null);
    try {
      const requestedNames: Partial<Record<Quadrant, string>> = {};
      ORDER.forEach((q, i) => {
        if (names[i]?.trim()) requestedNames[q] = names[i];
      });
      await store.buildScenarios({
        projectId: store.activeProjectId,
        axisA: { signalId: axes[0], label: a.axis, polePos: a.pos, poleNeg: a.neg },
        axisB: { signalId: axes[1], label: b.axis, polePos: b.pos, poleNeg: b.neg },
        independenceState: independence!.state,
        independenceRationale: independence!.rationale,
        requestedNames,
      });
      try {
        localStorage.removeItem("fm.reaxReview");
      } catch {}
      onClose();
      const w = window as FmWindow;
      if (w.FM_toast) w.FM_toast({ message: "Your four futures are ready", actionText: "Open Futures", action: "open-canvas", duration: 4000 });
      if (openCanvas && navigate) navigate("/futures");
    } catch (err) {
      console.error("[matrix] buildScenarios failed", err);
      setError("Couldn't build your futures. Try again, or pick a different pair.");
    } finally {
      setBuilding(false);
    }
  };

  // Esc close, body lock, Enter = primary.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter") {
        const tag = (document.activeElement && document.activeElement.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (step < 3) {
          if (axesValid) setStep((s) => s + 1);
        } else if (canBuild && !building) build();
      }
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  });

  if (!open) return null;

  const STEPS = [
    { n: 1, label: "Confirm the two" },
    { n: 2, label: "Preview & name" },
    { n: 3, label: "Confirm" },
  ];

  const AxisSlot = ({ slot }: { slot: number }) => {
    const sig = sigById(axes[slot]);
    const m = axisMeta(sig);
    return (
      <div className="relative flex-1">
        <div className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">{slot === 0 ? "First force" : "Second force"}</div>
        <div className="flex items-center gap-2 rounded-[9px] border border-border px-3 py-2.5">
          <span className="h-[9px] w-[9px] flex-shrink-0 rounded-full" style={{ background: (sig && CAT_COLOR[sig.category]) || "#9CA3AF" }} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-brand-dark">{m.axis}</div>
            <div className="truncate text-[11px] text-text-3">{sig && sig.title}</div>
          </div>
          <button onClick={() => setChangingFor(changingFor === slot ? null : slot)} className="flex-shrink-0 border-0 bg-transparent text-xs font-medium text-brand-orange">
            Change
          </button>
        </div>
        {changingFor === slot && (
          <div className="slide-up absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-[220px] overflow-auto rounded-[10px] border border-border bg-white p-1.5 shadow-[0_12px_30px_rgba(15,23,42,0.14)]">
            {candidates.map((c) => {
              const sel = axes[slot] === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setAxes((prev) => {
                      const nx = [...prev];
                      nx[slot] = c.id;
                      return nx;
                    });
                    setChangingFor(null);
                  }}
                  className={cn("flex w-full items-center gap-2 rounded-[7px] border-0 px-2.5 py-2 text-left", sel ? "bg-brand-orangeLight" : "bg-transparent hover:bg-[#FAFAFA]")}
                >
                  <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: CAT_COLOR[c.category] }} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-brand-dark">{c.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Build your four futures"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fade-in fixed inset-0 z-[1000] flex items-center justify-center bg-[rgba(30,27,46,0.40)] p-6 backdrop-blur-[4px]"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="slide-up relative flex max-h-[calc(100vh-48px)] w-full max-w-[640px] flex-col rounded-xl bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.25),0_8px_24px_rgba(15,23,42,0.12)]"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border-0 bg-transparent text-muted-foreground hover:bg-bg"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="6" y1="18" x2="18" y2="6" />
          </svg>
        </button>

        <div className="pr-8">
          <h2 className="text-xl font-semibold tracking-[-0.01em] text-brand-dark">Build your four futures</h2>
          <div className="mt-1 text-[13.5px] text-muted-foreground">Confirm the two forces that shape your futures, and the AI will build four futures from them.</div>
        </div>

        {/* Stepper */}
        <div className="my-4 flex items-center gap-2">
          {STEPS.map((s, i) => (
            <React.Fragment key={s.n}>
              <button onClick={() => (s.n === 1 || axesValid) && setStep(s.n)} className="flex items-center gap-[7px] border-0 bg-transparent p-0">
                <span
                  className={cn(
                    "flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold",
                    step >= s.n ? "bg-brand-orange text-white" : "bg-border text-muted-foreground"
                  )}
                >
                  {s.n}
                </span>
                <span className={cn("text-[12.5px]", step === s.n ? "font-semibold text-brand-dark" : "font-medium text-muted-foreground")}>{s.label}</span>
              </button>
              {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
            </React.Fragment>
          ))}
        </div>

        <div className="scroll-y min-h-[180px] flex-1 overflow-auto">
          {step === 1 && (
            <div>
              <div className="flex items-start gap-3.5">
                <AxisSlot slot={0} />
                <div className="pt-[30px] text-base text-text-3">×</div>
                <AxisSlot slot={1} />
              </div>
              <div className="mt-4 rounded-[9px] bg-[#F9FAFB] px-3 py-2.5 text-[12.5px] text-muted-foreground">
                The two:{" "}
                <strong className="font-semibold text-brand-dark">
                  {a.axis} × {b.axis}
                </strong>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="flex gap-1.5">
                <div className="flex w-4 items-center justify-center">
                  <span className="whitespace-nowrap text-[10px] uppercase tracking-[0.6px] text-muted-foreground [writing-mode:vertical-rl] [transform:rotate(180deg)]">{a.axis}</span>
                </div>
                <div className="flex-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    {ORDER.map((q, i) => {
                      const combo = { TL: `${a.pos} + ${b.neg}`, TR: `${a.pos} + ${b.pos}`, BL: `${a.neg} + ${b.neg}`, BR: `${a.neg} + ${b.pos}` }[q];
                      return (
                        <div key={q} className="flex min-h-[78px] flex-col gap-1.5 rounded-md p-2.5" style={{ background: QUAD_TINT[q] }}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold" style={{ color: QUAD_COLOR[q] }}>
                              {q}
                            </span>
                          </div>
                          <input
                            value={names[i] || ""}
                            onChange={(e) =>
                              setNames((prev) => {
                                const nx = [...prev];
                                nx[i] = e.target.value;
                                return nx;
                              })
                            }
                            placeholder="Named by the AI, or type your own"
                            className="w-full border-0 border-b border-dashed border-b-transparent bg-transparent p-0 text-[12.5px] font-semibold text-brand-dark outline-none"
                            onFocus={(e) => (e.target.style.borderBottomColor = QUAD_COLOR[q])}
                            onBlur={(e) => (e.target.style.borderBottomColor = "transparent")}
                          />
                          <div className="mt-auto text-[10.5px] text-muted-foreground">{combo}</div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 text-center">
                    <span className="text-[10px] uppercase tracking-[0.6px] text-muted-foreground">{b.axis}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              {checkState === "checking" && (
                <div className="mb-3 flex items-center gap-2 text-[12.5px] text-muted-foreground">
                  <Icons.Loader size={12} className="animate-spin" /> The AI is checking these two can make four different futures…
                </div>
              )}
              {checkState === "failed" && (
                <div className="mb-3 flex items-center gap-2 rounded-md border border-border p-2.5 text-[12.5px] text-muted-foreground">
                  The check on these two didn&apos;t run.
                  <button className="border-0 bg-transparent p-0 font-medium text-brand-orange" onClick={() => setCheckRun((n) => n + 1)}>
                    Try again
                  </button>
                </div>
              )}
              {independence?.state === "independent" && <div className="mb-3 text-[12.5px] text-[#047857]">✓ These two can make four different futures.</div>}
              {independence && independence.state !== "independent" && (
                <div className="mb-3 rounded-md border border-[rgba(245,158,11,0.4)] bg-[#FFFBEB] p-2.5 text-[12.5px] text-[#92400E]">
                  {independence.state === "correlated"
                    ? "These two look linked: one of the four combinations of their ends can't really happen, so you'd get fewer than four futures. Pick a different pair."
                    : "The AI couldn't judge these two: at least one needs clearer ends. Name both ends on Signals, or pick a different pair."}
                  {independence.rationale.length > 0 && (
                    <ul className="mb-0 mt-1.5 list-disc pl-4">
                      {independence.rationale.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="mb-3.5 text-[13.5px] leading-[1.5] text-[#374151]">
                This will create <strong className="text-brand-dark">four futures</strong>, each with an AI-written story of how it comes about. You
                can rename or edit them later on the Futures page.
              </div>
              <label className="flex cursor-pointer items-center gap-[9px] text-[13px] text-brand-dark">
                <span
                  onClick={() => setOpenCanvas((o) => !o)}
                  className={cn("inline-flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-[5px] border-[1.5px]", openCanvas ? "border-brand-orange bg-brand-orange" : "border-border-strong bg-white")}
                >
                  {openCanvas && (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
                Open the Futures page after building
              </label>
              <div className="mt-3.5 flex flex-col gap-1.5">
                {ORDER.map((q, i) => (
                  <div key={q} className="flex items-center gap-2 text-[12.5px] text-brand-dark">
                    <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: QUAD_COLOR[q] }} />
                    <span className={cn("font-semibold", !names[i]?.trim() && "font-normal text-muted-foreground")}>{names[i]?.trim() || "Named by the AI"}</span>
                    <span className="font-mono text-[10.5px] text-text-3">{q}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-3.5 rounded-md border border-[rgba(239,68,68,0.4)] bg-[#FEF2F2] p-3">
              <div className="mb-1.5 text-[12.5px] text-[#991B1B]">{error}</div>
              <button onClick={build} className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[#EF4444]">
                Retry
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#F3F4F6] pt-3.5">
          <button onClick={onClose} className="border-0 bg-transparent px-1 py-1.5 text-[13.5px] font-medium text-muted-foreground hover:text-brand-dark">
            Cancel
          </button>
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button onClick={() => setStep(step - 1)} className="rounded-md border border-border bg-white px-3.5 py-2 text-[13.5px] font-medium text-brand-dark">
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                onClick={() => axesValid && setStep(step + 1)}
                disabled={!axesValid}
                className="rounded-md border-0 bg-brand-orange px-4 py-2 text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            ) : (
              <button
                onClick={build}
                disabled={!canBuild || building}
                className="rounded-md border-0 bg-brand-orange px-4 py-2 text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {building ? (
                  <span className="inline-flex items-center gap-2">
                    <Icons.Loader size={13} className="animate-spin" /> The AI is building your futures (about a minute)…
                  </span>
                ) : (
                  "Build my four futures →"
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
