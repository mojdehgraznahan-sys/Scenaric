"use client";

// Matrix v4: drag to place (design/matrix_v4_drag/PLAN.md). Replaces MatrixV2's two-question side
// panel (MXAssess, MXQueue, MXStakes) with the grid itself:
//
//  * Forces not yet placed sit in a tray under the grid. Drag one onto the grid, or tap it and
//    then tap the grid. Placed circles can be dragged anywhere.
//  * Keyboard: a focused circle moves 5% per arrow key (1% with Shift); Enter saves, Escape
//    cancels. A tray chip's "Place in the middle" drops it at the centre to move from there.
//  * Dropping into "Plan around it" (top-left) asks which way the force is expected to go: that
//    end is what holds in every future. "Not sure yet" is allowed (a purple "?" on the circle),
//    and one line under the grid lists those still open; building the futures asks for them.
//  * The old "Plan around it" and Wildcards lists are gone (2026-12-26): the grid shows the first,
//    and wildcards are watched on Monitoring. Assumptions get their own Monitoring row (session 3).
//  * Axes: the two forces furthest into "Shapes your futures" are suggested; any top-right force
//    can be picked from its card. Moving an axis force out of that corner drops it from the axes,
//    with Undo. Once the futures are built, axis circles can still move within that corner, but
//    not out of it: that would change what the futures were built on ("Change axes…").
//
// Ranking stays the team's own judgment (SCHWARTZ_METHODOLOGY_SKILL.md): nothing here places or
// moves a force except the user's own drag, tap or key press.
import { Term } from "@/components/term";
import type { TermId } from "@/lib/glossary";
import * as React from "react";
import { MX4_QUADRANT_LABELS, mxQuadrantOf, needsDirection, suggestAxes, type MxQuadrant } from "@/lib/matrix-v4-mapping";
import { trayHeading } from "@/lib/step-readiness";
import { MX_CAT, MXAxisCard, MXChip, MXWorlds, mxLabel, mxPole, mxStrongestEvent, mxUseCss, type MxEvent, type MxForce } from "./matrix-parts";

export interface Mx4Placement {
  sigId: string;
  x: number;
  y: number;
  plausible: "a" | "b" | "both" | null;
  confirmed: boolean;
}

export interface Mx4Api {
  /** Save a drop. Throws when the save fails (the store has already put the circle back). */
  placeDrag: (sigId: string, x: number, y: number, plausible: "a" | "b" | null) => Promise<void>;
  setAxes: (ids: string[]) => void | Promise<void>;
  setHeadline: (sigId: string, side: "a" | "b", eventId: string) => void | Promise<void>;
}

export interface MatrixV4Props {
  signals: MxForce[];
  events: MxEvent[];
  placements: Mx4Placement[];
  axes: string[];
  headlines: Record<string, string>;
  focal?: string;
  horizon?: string;
  api: Mx4Api;
  /** Futures are built: axis circles can't move, and axis changes go through onReaxis. */
  lockAxes?: boolean;
  /** Opens "Change axes"; with an id, that axis starts un-picked (the user is swapping it out). */
  onReaxis?: (replaceId?: string) => void;
  onBuildScenarios?: () => void;
  buildLabel?: string;
  onNavigate?: (path: string) => void;
  /** /matrix?focus=<id>: opens that force's card, or highlights its tray chip. */
  initialSelected?: string;
  /** Notification for the host (Ask AI context); the host never drives the selection back. */
  onSelectForce?: (id: string | null) => void;
}

const QUAD_STYLE: Record<MxQuadrant, { bg: string; fg: string; hint: string }> = {
  critical: { bg: "#FFF7ED", fg: "#C2410C", hint: "Big, and could go either way" },
  predetermined: { bg: "#F5F3FF", fg: "#6D28D9", hint: "Big, and you can tell which way" },
  monitor: { bg: "#EFF6FF", fg: "#1D4ED8", hint: "Smaller, and could go either way" },
  background: { bg: "#FAFAF9", fg: "#4B5563", hint: "Smaller, and predictable" },
};

// Each zone's method term, explained on the selected force's zone line (glossary.ts).
const ZONE_TERM: Record<MxQuadrant, TermId> = { critical: "critical_uncertainty", predetermined: "predetermined", monitor: "monitor_zone", background: "background_zone" };

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const catColor = (s: MxForce) => (MX_CAT[s.category] || ["#F3F4F6", "#6B7280"])[1];
const hasPoles = (s: MxForce) => !!(s.poles[0]?.trim() && s.poles[1]?.trim());

// Up to three letters for a circle, from the title's first real word.
function circleLabel(s: MxForce): string {
  const w = (s.title || "").split(/\s+/).filter((x) => /^[A-Za-z]/.test(x) && x.length > 2);
  return (w[0] || s.title || "?").slice(0, 3);
}

// Display-only nudge so overlapping circles stay clickable. Stored positions are never changed.
function nudged(list: { id: string; x: number; y: number }[]): Record<string, { x: number; y: number }> {
  const OFF = [[0, 0], [5, 4], [-5, 4], [4, -5], [-4, -5], [7, 0], [-7, 0], [0, 7]];
  const out: Record<string, { x: number; y: number }> = {};
  const done: { x: number; y: number }[] = [];
  for (const p of list) {
    let c = { x: p.x, y: p.y };
    for (let i = 1; i < OFF.length * 2 && done.some((q) => Math.abs(q.x - c.x) < 5 && Math.abs(q.y - c.y) < 5); i++) {
      const o = OFF[(i % (OFF.length - 1)) + 1];
      const k = i < OFF.length ? 1 : 1.7;
      c = { x: clamp(p.x + o[0] * k, 3, 97), y: clamp(p.y + o[1] * k, 3, 97) };
    }
    out[p.id] = c;
    done.push(c);
  }
  return out;
}

type DragState = { id: string; fromTray: boolean; startX: number; startY: number; moved: boolean };

export function MatrixV4({ signals, events, placements, axes, headlines, focal, horizon, api, lockAxes, onReaxis, onBuildScenarios, buildLabel, onNavigate, initialSelected, onSelectForce }: MatrixV4Props) {
  mxUseCss();
  const pBy = React.useMemo(() => Object.fromEntries(placements.map((p) => [p.sigId, p])), [placements]);
  const sigBy = React.useMemo(() => Object.fromEntries(signals.map((s) => [s.id, s])), [signals]);
  // Each signal's one concrete event, shown while placing so people judge something real
  // (Phase 7 of the signals/events plan). Null for a signal with no events yet.
  const strongestBy = React.useMemo(() => Object.fromEntries(signals.map((s) => [s.id, mxStrongestEvent(s, events, headlines)])), [signals, events, headlines]);
  const unplaced = signals.filter((s) => !pBy[s.id]);
  const placedSignals = signals.filter((s) => pBy[s.id]);

  const initialIsPlaced = !!(initialSelected && pBy[initialSelected]);
  const [selected, setSelected] = React.useState<string | null>(initialIsPlaced ? initialSelected! : null);
  const [armed, setArmed] = React.useState<string | null>(initialSelected && !initialIsPlaced && sigBy[initialSelected] ? initialSelected : null);
  const [hover, setHover] = React.useState<string | null>(null);
  const [dragPos, setDragPos] = React.useState<{ id: string; x: number; y: number; overGrid: boolean; clientX: number; clientY: number } | null>(null);
  const [kbd, setKbd] = React.useState<{ id: string; x: number; y: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // One bar under the grid: an Undo after an axis drops out, or why a move was refused.
  const [notice, setNotice] = React.useState<{ text: string; actionLabel?: string; run?: () => Promise<void> | void } | null>(null);
  const [suggestionDismissed, setSuggestionDismissed] = React.useState(false);
  const [gateOpen, setGateOpen] = React.useState(false);
  const [narrow, setNarrow] = React.useState(false);

  const gridRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<DragState | null>(null);
  // A drag ends with a click event on the same element; swallow it so a drag never also selects.
  const suppressClickAfterDrag = React.useRef(false);
  const circleRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const focusAfterPlace = React.useRef<string | null>(null);
  const gateRef = React.useRef<HTMLDivElement>(null);

  // A tapped tray chip counts as the selection too, so Ask AI's "Help me place this force" can
  // help with a force that isn't on the grid yet.
  React.useEffect(() => {
    onSelectForce?.(selected ?? armed);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- notification only; the host's callback isn't stable
  }, [selected, armed]);

  // The selected force's card floats beside its circle on a wide grid, and sits under it on a narrow one.
  React.useEffect(() => {
    const el = gridRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 10_000);
    return () => clearTimeout(t);
  }, [notice]);

  // Keyboard placement: focus the circle a tray chip just became.
  React.useEffect(() => {
    const id = focusAfterPlace.current;
    if (id && pBy[id] && circleRefs.current[id]) {
      circleRefs.current[id]!.focus();
      focusAfterPlace.current = null;
    }
  }, [pBy]);

  const toPct = (clientX: number, clientY: number) => {
    const r = gridRef.current!.getBoundingClientRect();
    return {
      x: clamp(((clientX - r.left) / r.width) * 100),
      y: clamp(((clientY - r.top) / r.height) * 100),
      overGrid: clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom,
    };
  };

  // ── Saving a drop ──
  const commit = async (id: string, x: number, y: number) => {
    const before = pBy[id];
    const wasAxis = axes.includes(id);
    const quad = mxQuadrantOf({ x, y });
    // Left of centre keeps a settled end it already had on the left; anything else asks again.
    const keep = before && before.x <= 50 && (before.plausible === "a" || before.plausible === "b") ? before.plausible : null;
    const plausible = x > 50 ? null : keep;
    setError(null);
    // Futures are built on the two axes: they may move within "Shapes your futures", not out of it.
    if (lockAxes && wasAxis && quad !== "critical") {
      setNotice({
        text: `Your four futures are built on "${sigBy[id]?.title ?? "this signal"}", so it stays in the top-right corner. To swap it out, change your axes.`,
        actionLabel: onReaxis ? "Change axes…" : undefined,
        run: onReaxis ? () => onReaxis(id) : undefined,
      });
      return;
    }
    try {
      await api.placeDrag(id, x, y, plausible);
    } catch (err) {
      console.error("[matrix] couldn't save placement", err);
      setError("Couldn't save that move. It's back where it was. Try again.");
      return;
    }
    if (quad === "predetermined" && !plausible) setSelected(id);
    // An axis force dragged out of "Shapes your futures" can't stay an axis (set_axes requires
    // that corner). Futures not built yet, so drop it from the axes, with Undo.
    if (wasAxis && quad !== "critical" && !lockAxes) {
      const prevAxes = axes;
      await Promise.resolve(api.setAxes(axes.filter((a) => a !== id)));
      setNotice({
        text: `"${sigBy[id]?.title ?? "That signal"}" is no longer one of the two that shape your futures.`,
        actionLabel: "Undo",
        run: async () => {
          if (before) await api.placeDrag(id, before.x, before.y, before.x <= 50 && (before.plausible === "a" || before.plausible === "b") ? before.plausible : null);
          await Promise.resolve(api.setAxes(prevAxes));
        },
      });
    }
  };

  const setDirection = async (id: string, dir: "a" | "b") => {
    const p = pBy[id];
    if (!p) return;
    setError(null);
    try {
      await api.placeDrag(id, p.x, p.y, dir);
    } catch (err) {
      console.error("[matrix] couldn't save direction", err);
      setError("Couldn't save that. Try again.");
    }
  };

  // ── Pointer: circles and tray chips share one drag ──
  const onPointerDown = (e: React.PointerEvent<HTMLElement>, id: string, fromTray: boolean) => {
    suppressClickAfterDrag.current = false;
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id, fromTray, startX: e.clientX, startY: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || !gridRef.current) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    d.moved = true;
    const p = toPct(e.clientX, e.clientY);
    setDragPos({ id: d.id, ...p, clientX: e.clientX, clientY: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragPos(null);
    if (!d || !d.moved || !gridRef.current) return; // a plain click: onClick handles it
    suppressClickAfterDrag.current = true; // the click that follows this drag isn't a click
    const p = toPct(e.clientX, e.clientY);
    if (d.fromTray && !p.overGrid) return; // dropped outside the grid: stays in the tray
    setArmed(null);
    void commit(d.id, p.x, p.y);
  };
  const takeClick = () => {
    const was = suppressClickAfterDrag.current;
    suppressClickAfterDrag.current = false;
    return !was;
  };

  const onGridClick = (e: React.MouseEvent) => {
    if (!armed) {
      setSelected(null);
      return;
    }
    const p = toPct(e.clientX, e.clientY);
    const id = armed;
    setArmed(null);
    void commit(id, p.x, p.y);
  };

  const placeInMiddle = (id: string) => {
    setArmed(null);
    focusAfterPlace.current = id;
    void commit(id, 50, 50);
  };

  const onCircleKey = (e: React.KeyboardEvent, id: string) => {
    const p = pBy[id];
    if (!p) return;
    const step = e.shiftKey ? 1 : 5;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) {
      e.preventDefault();
      const from = kbd?.id === id ? kbd : { x: p.x, y: p.y };
      setKbd({ id, x: clamp(from.x + d[e.key][0]), y: clamp(from.y + d[e.key][1]) });
      return;
    }
    if (e.key === "Enter" && kbd?.id === id) {
      e.preventDefault();
      const k = kbd;
      setKbd(null);
      void commit(id, k.x, k.y);
      return;
    }
    if (e.key === "Escape") {
      setKbd(null);
      setSelected(null);
    }
  };

  // ── Axes ──
  const critical = placedSignals.filter((s) => pBy[s.id].confirmed && mxQuadrantOf(pBy[s.id]) === "critical");
  const suggestion: string[] = React.useMemo(() => {
    if (lockAxes || axes.length >= 2) return [];
    const rows = placements.map((p) => ({ signalId: p.sigId, x: p.x, y: p.y, confirmed: p.confirmed }));
    if (axes.length === 1) {
      const other = suggestAxes(rows.filter((r) => r.signalId !== axes[0]))[0];
      return other ? [axes[0], other] : [];
    }
    const two = suggestAxes(rows);
    return two.length === 2 ? two : [];
  }, [placements, axes, lockAxes]);

  const toggleAxis = (id: string, replace?: string) => {
    if (axes.includes(id)) return api.setAxes(axes.filter((a) => a !== id));
    if (replace) return api.setAxes(axes.map((a) => (a === replace ? id : a)));
    if (axes.length < 2) return api.setAxes([...axes, id]);
  };

  // ── Build gate: every "Plan around it" force needs its direction first ──
  const predet = placedSignals.filter((s) => mxQuadrantOf(pBy[s.id]) === "predetermined");
  const missingDirection = predet.filter((s) => needsDirection(pBy[s.id]) || (!pBy[s.id].confirmed && !(pBy[s.id].plausible === "a" || pBy[s.id].plausible === "b")));
  const build = onBuildScenarios
    ? () => {
        if (!lockAxes && missingDirection.length > 0) {
          setGateOpen(true);
          setTimeout(() => gateRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
          return;
        }
        onBuildScenarios();
      }
    : undefined;

  const ax = axes.map((id) => sigBy[id]).filter((s): s is MxForce => !!s);
  const shared = ax.length === 2 ? events.filter((e) => !e.wildcard && ax.every((s) => (e.links || []).some((l) => l.sigId === s.id))) : [];
  const anyOld = placements.some((p) => !p.confirmed);

  const display = nudged(placedSignals.map((s) => ({ id: s.id, x: pBy[s.id].x, y: pBy[s.id].y })));
  const sel = selected ? sigBy[selected] : undefined;
  const selP = selected ? pBy[selected] : undefined;
  const selPos = selected ? (kbd?.id === selected ? kbd : display[selected]) : undefined;

  const directionButtons = (s: MxForce, compact?: boolean) => (
    <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {(["a", "b"] as const).map((side) => (
        <button
          key={side}
          className={pBy[s.id]?.plausible === side ? "mx-btn mx-btn-primary mx-btn-sm" : "mx-btn mx-btn-ghost mx-btn-sm"}
          style={{ whiteSpace: "normal", textAlign: "left", lineHeight: 1.3, maxWidth: compact ? 200 : undefined }}
          onClick={(e) => {
            e.stopPropagation();
            void setDirection(s.id, side);
          }}
        >
          {mxPole(s, side)}
        </button>
      ))}
    </span>
  );

  // ── The selected force's card ──
  const card = sel && selP && selPos && (
    <div
      role="dialog"
      aria-label={sel.title}
      onClick={(e) => e.stopPropagation()}
      className="mx-card"
      style={{
        ...(narrow
          ? { position: "relative", marginTop: 10 }
          : {
              position: "absolute",
              width: 280,
              zIndex: 5,
              left: selPos.x > 55 ? `calc(${selPos.x}% - 300px)` : `calc(${selPos.x}% + 26px)`,
              ...(selPos.y < 60 ? { top: `calc(${selPos.y}% - 18px)` } : { bottom: `calc(${100 - selPos.y}% - 18px)` }),
            }),
        boxShadow: "0 10px 30px rgba(0,0,0,.12)",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <MXChip cat={sel.category} small />
        <button className="mx-link" aria-label="Close" style={{ fontSize: 16, lineHeight: 1, color: "#6B7280" }} onClick={() => setSelected(null)}>
          ×
        </button>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{mxLabel(sel)}</span>
        {sel.question && <span style={{ fontSize: 11.5, color: "#9CA3AF", lineHeight: 1.35 }}>{sel.title}</span>}
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12, color: "#4B5563", lineHeight: 1.4 }}>
        <span>← {mxPole(sel, "a")}</span>
        <span>{mxPole(sel, "b")} →</span>
      </span>
      {strongestBy[sel.id] && (
        <span style={{ fontSize: 12, lineHeight: 1.45, background: "#F9FAFB", borderRadius: 8, padding: "7px 9px", color: "#374151" }}>
          <span style={{ display: "block", fontSize: 10.5, color: "#9CA3AF", marginBottom: 2 }}>
            {strongestBy[sel.id]!.ev.status === "observed" ? "HAPPENED" : "COULD HAPPEN"} · PUSHES TOWARD {mxPole(sel, strongestBy[sel.id]!.side).toUpperCase()}
          </span>
          e.g. {strongestBy[sel.id]!.ev.title}
        </span>
      )}
      {(() => {
        const q = mxQuadrantOf(selP);
        const st = QUAD_STYLE[q];
        return (
          <span style={{ fontSize: 12, borderRadius: 8, padding: "7px 9px", background: st.bg, color: st.fg, lineHeight: 1.45 }}>
            <b>
              <Term id={ZONE_TERM[q]}>{MX4_QUADRANT_LABELS[q]}</Term>.
            </b>{" "}
            {st.hint}.
            {!selP.confirmed && <span style={{ display: "block", marginTop: 3 }}>From an earlier version. Drag it, or keep it here.</span>}
          </span>
        );
      })()}

      {mxQuadrantOf(selP) === "predetermined" && (
        <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600 }}>Which way do you expect it to go?</span>
          {directionButtons(sel)}
          <span style={{ fontSize: 11.5, color: "#6B7280" }}>
            {selP.plausible === "a" || selP.plausible === "b" ? "This end holds in all four futures." : "Not sure yet? Leave it for now. You'll be asked before building your futures."}
          </span>
        </span>
      )}
      {!selP.confirmed && mxQuadrantOf(selP) !== "predetermined" && (
        <button className="mx-btn mx-btn-ghost mx-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => void commit(sel.id, selP.x, selP.y)}>
          Keep it here
        </button>
      )}

      {mxQuadrantOf(selP) === "critical" && selP.confirmed && (
        <span style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid #F3F4F6", paddingTop: 9 }}>
          {lockAxes ? (
            axes.includes(sel.id) ? (
              <span style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.45 }}>
                Your four futures are built on this one. It can move within this corner; to swap it out,{" "}
                {onReaxis && (
                  <button className="mx-link" onClick={() => onReaxis(sel.id)}>
                    change axes…
                  </button>
                )}
              </span>
            ) : null
          ) : axes.includes(sel.id) ? (
            <button className="mx-btn mx-btn-ghost mx-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => void toggleAxis(sel.id)}>
              Remove from the two that shape your futures
            </button>
          ) : axes.length < 2 ? (
            <button className="mx-btn mx-btn-soft mx-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => void toggleAxis(sel.id)}>
              Use as one of the two that shape your futures
            </button>
          ) : (
            <>
              <span style={{ fontSize: 12, color: "#6B7280" }}>Use this instead of:</span>
              {ax.map((a) => (
                <button key={a.id} className="mx-btn mx-btn-ghost mx-btn-sm" style={{ alignSelf: "flex-start", whiteSpace: "normal", textAlign: "left" }} onClick={() => void toggleAxis(sel.id, a.id)}>
                  {a.title}
                </button>
              ))}
            </>
          )}
        </span>
      )}

      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11.5, color: "#6B7280" }}>
        <span>{events.filter((e) => (e.links || []).some((l) => l.sigId === sel.id)).length} linked events</span>
        {onNavigate && (
          <button className="mx-link" onClick={() => onNavigate("/signals")}>
            Open on Signals →
          </button>
        )}
      </span>
      <span style={{ fontSize: 11, color: "#9CA3AF" }}>Tip: arrow keys move it, Enter saves.</span>
    </div>
  );

  // Hover tooltip: drawn outside the grid (which crops to its rounded corners), flipped below the
  // circle near the top edge and kept inside the grid's width near the sides.
  const tipFor = hover && !dragPos && hover !== selected ? sigBy[hover] : undefined;
  const tipPos = tipFor ? display[tipFor.id] : undefined;
  const hoverTip = tipFor && tipPos && (
    <span
      role="tooltip"
      style={{
        position: "absolute",
        zIndex: 6,
        pointerEvents: "none",
        ...(tipPos.y < 18 ? { top: `calc(${tipPos.y}% + 24px)` } : { bottom: `calc(${100 - tipPos.y}% + 24px)` }),
        ...(tipPos.x > 75 ? { right: `calc(${100 - tipPos.x}% - 16px)` } : tipPos.x < 25 ? { left: `calc(${tipPos.x}% - 16px)` } : { left: `${tipPos.x}%`, transform: "translateX(-50%)" }),
        background: "#1E1B2E",
        color: "#fff",
        fontSize: 12,
        fontWeight: 500,
        lineHeight: 1.35,
        padding: "7px 10px",
        borderRadius: 8,
        width: "max-content",
        maxWidth: 260,
        textAlign: "left",
        boxShadow: "0 6px 18px rgba(0,0,0,.2)",
      }}
    >
      {mxLabel(tipFor)}
      <span style={{ display: "block", color: "#D1D5DB", fontSize: 11, marginTop: 3 }}>
        ← {mxPole(tipFor, "a")} · {mxPole(tipFor, "b")} →
      </span>
      {lockAxes && axes.includes(tipFor.id) && <span style={{ display: "block", color: "#FDBA74", fontSize: 11, marginTop: 3 }}>Your futures are built on this one, so it stays in this corner.</span>}
      {pBy[tipFor.id] && !pBy[tipFor.id].confirmed && <span style={{ display: "block", color: "#FDBA74", fontSize: 11, marginTop: 3 }}>From an earlier version. Drag to confirm.</span>}
    </span>
  );

  const quadCell = (q: MxQuadrant) => (
    <div style={{ background: QUAD_STYLE[q].bg, position: "relative" }}>
      <span style={{ position: "absolute", top: 8, [q === "critical" || q === "monitor" ? "right" : "left"]: 10, display: "flex", flexDirection: "column", alignItems: q === "critical" || q === "monitor" ? "flex-end" : "flex-start", gap: 1, pointerEvents: "none" }}>
        <span className="mx-mono" style={{ fontSize: 9.5, color: QUAD_STYLE[q].fg }}>
          {MX4_QUADRANT_LABELS[q].toUpperCase()}
        </span>
        <span style={{ fontSize: 10.5, color: "#9CA3AF" }}>{QUAD_STYLE[q].hint}</span>
      </span>
    </div>
  );

  return (
    <div className="mx-root" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, maxWidth: 680 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Sort your signals</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 3, textWrap: "pretty" }}>
            Drag each signal to where it belongs. The ones that would change your plans most, and that could go either way, shape your four futures.
          </div>
        </div>
        {lockAxes && onReaxis && (
          <button className="mx-btn mx-btn-ghost mx-btn-sm" onClick={() => onReaxis()}>
            Change axes…
          </button>
        )}
      </div>
      {focal && (
        <div style={{ fontSize: 12.5, color: "#7C2D12", background: "#FFF7ED", border: "1px solid #FED7AA", borderRadius: 10, padding: "9px 12px", lineHeight: 1.5 }}>
          <span className="mx-mono" style={{ fontSize: 10, color: "#C2410C" }}>
            YOUR QUESTION{" "}
          </span>
          {focal}
        </div>
      )}

      {suggestion.length === 2 && !suggestionDismissed && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", background: "#FFF7ED", border: "1px solid #FED7AA", borderRadius: 10, padding: "10px 12px" }}>
          <span style={{ fontSize: 13, lineHeight: 1.45, color: "#7C2D12" }}>
            Use <b>{sigBy[suggestion[0]]?.title}</b> and <b>{sigBy[suggestion[1]]?.title}</b> as the two that shape your futures?
          </span>
          <span style={{ display: "flex", gap: 6 }}>
            <button className="mx-btn mx-btn-primary mx-btn-sm" onClick={() => void api.setAxes(suggestion)}>
              Use these two
            </button>
            <button className="mx-btn mx-btn-ghost mx-btn-sm" onClick={() => setSuggestionDismissed(true)}>
              I&apos;ll choose
            </button>
          </span>
        </div>
      )}
      {suggestionDismissed && axes.length < 2 && !lockAxes && (
        <span style={{ fontSize: 12, color: "#6B7280" }}>Click a signal in the top-right corner and choose &ldquo;Use as one of the two&rdquo;.</span>
      )}

      {/* ── The grid ── */}
      <div style={{ display: "grid", gridTemplateColumns: "22px minmax(0,1fr)", gridTemplateRows: "auto minmax(0,1fr) auto", columnGap: 6, rowGap: 4 }}>
        <div></div>
        <div className="mx-mono" style={{ fontSize: 10, color: "#6B7280" }}>
          A LOT
        </div>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", textAlign: "center", fontSize: 11, color: "#4B5563" }}>How much would it change your plans? →</div>
        <div style={{ position: "relative" }}>
          <div
            ref={gridRef}
            onClick={onGridClick}
            style={{
              position: "relative",
              // Full width; height follows the window so the whole grid fits on screen.
              height: "clamp(420px, calc(100vh - 300px), 900px)",
              borderRadius: 12,
              overflow: "hidden",
              border: armed || dragPos ? "1.5px dashed #F97316" : "1px solid #E5E7EB",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gridTemplateRows: "1fr 1fr",
              gap: 1,
              background: "#E5E7EB",
              cursor: armed ? "crosshair" : "default",
              touchAction: "none",
            }}
          >
            {quadCell("predetermined")}
            {quadCell("critical")}
            {quadCell("background")}
            {quadCell("monitor")}
            {placedSignals.map((s) => {
              const pl = pBy[s.id];
              const pos = dragPos?.id === s.id ? dragPos : kbd?.id === s.id ? kbd : display[s.id];
              const c = catColor(s);
              const isAxis = axes.includes(s.id);
              const isSel = selected === s.id;
              const locked = lockAxes && isAxis;
              const askDirection = needsDirection(pl);
              return (
                <button
                  key={s.id}
                  ref={(el) => {
                    circleRefs.current[s.id] = el;
                  }}
                  className={dragPos?.id === s.id || kbd?.id === s.id ? undefined : "mx-dot"}
                  onPointerDown={(e) => onPointerDown(e, s.id, false)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (takeClick()) setSelected(isSel ? null : s.id);
                  }}
                  onKeyDown={(e) => onCircleKey(e, s.id)}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  // Keyboard users get the same tip (the signal's question) as mouse users.
                  onFocus={() => setHover(s.id)}
                  onBlur={() => setHover((h) => (h === s.id ? null : h))}
                  aria-label={`${mxLabel(s)}. ${MX4_QUADRANT_LABELS[mxQuadrantOf(pl)]}.${locked ? " Your futures are built on it, so it stays in this corner." : ""} Arrow keys move it, Enter saves.`}
                  style={{
                    position: "absolute",
                    left: `calc(${pos.x}% - 16px)`,
                    top: `calc(${pos.y}% - 16px)`,
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    padding: 0,
                    cursor: dragPos?.id === s.id ? "grabbing" : "grab",
                    zIndex: isSel || hover === s.id || dragPos?.id === s.id ? 3 : 2,
                    background: pl.confirmed ? c : "#fff",
                    color: pl.confirmed ? "#fff" : c,
                    border: pl.confirmed ? "2px solid #fff" : `1.5px dashed ${c}`,
                    boxShadow: isSel ? "0 0 0 3px #F97316" : isAxis ? `0 0 0 3px #fff, 0 0 0 5px ${c}` : "0 1px 3px rgba(0,0,0,.15)",
                    fontFamily: "var(--font-mono,monospace)",
                    fontSize: 9.5,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    touchAction: "none",
                    userSelect: "none",
                  }}
                >
                  {circleLabel(s)}
                  {locked && (
                    <span aria-hidden title="Your futures are built on this one" style={{ position: "absolute", top: -7, right: -7, width: 16, height: 16, borderRadius: 999, background: "#1E1B2E", border: "1.5px solid #fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <svg width="8" height="9" viewBox="0 0 8 9" fill="none">
                        <rect x="0.5" y="3.8" width="7" height="4.7" rx="1" fill="#fff" />
                        <path d="M2 3.8V2.6a2 2 0 0 1 4 0v1.2" stroke="#fff" strokeWidth="1.2" />
                      </svg>
                    </span>
                  )}
                  {askDirection && (
                    <span aria-hidden style={{ position: "absolute", top: -6, right: -6, width: 15, height: 15, borderRadius: 999, background: "#6D28D9", color: "#fff", fontSize: 10, lineHeight: "15px", fontFamily: "var(--font-sans,sans-serif)" }}>
                      ?
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {hoverTip}
          {!narrow && card}
        </div>
        <div></div>
        <div className="mx-mono" style={{ fontSize: 10, color: "#6B7280", display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span>A LITTLE · I CAN CALL IT</span>
          <span style={{ fontFamily: "var(--font-sans,sans-serif)", fontSize: 11, color: "#4B5563", letterSpacing: 0 }}>
            How sure are you which way it goes{horizon ? ` by ${horizon}` : ""}? →
          </span>
          <span>COULD GO EITHER WAY</span>
        </div>
      </div>
      {narrow && card}

      {error && (
        <span role="alert" style={{ fontSize: 12.5, color: "#B91C1C" }}>
          {error}
        </span>
      )}
      {notice && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12.5, background: "#1E1B2E", color: "#fff", borderRadius: 10, padding: "9px 12px", alignSelf: "flex-start", lineHeight: 1.45 }}>
          <span>{notice.text}</span>
          {notice.actionLabel && notice.run && (
            <button
              className="mx-link"
              style={{ color: "#FDBA74" }}
              onClick={() => {
                const n = notice;
                setNotice(null);
                Promise.resolve(n.run!()).catch((err) => {
                  console.error("[matrix] notice action failed", err);
                  setError("That didn't work. Try again.");
                });
              }}
            >
              {notice.actionLabel}
            </button>
          )}
          <button className="mx-link" aria-label="Dismiss" style={{ color: "#9CA3AF" }} onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      )}

      {/* "Plan around it" forces without a direction: one line, names open their cards. Emphasised
          after "Build my four futures" is clicked, since building needs them (each holds in all four). */}
      {missingDirection.length > 0 && (
        <div
          ref={gateRef}
          role={gateOpen ? "alert" : undefined}
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 6,
            flexWrap: "wrap",
            fontSize: 12.5,
            lineHeight: 1.5,
            color: "#5B21B6",
            background: gateOpen ? "#F5F3FF" : "transparent",
            border: gateOpen ? "1px solid #7C3AED" : "1px solid transparent",
            borderRadius: 10,
            padding: gateOpen ? "9px 12px" : "0",
          }}
        >
          <span>
            {gateOpen ? "Before building your four futures, say which way " : ""}
            {missingDirection.length === 1 ? "1 signal" : `${missingDirection.length} signals`} in Plan around it {gateOpen ? (missingDirection.length === 1 ? "goes" : "go") : missingDirection.length === 1 ? "still needs a direction" : "still need a direction"}:
          </span>
          {missingDirection.map((s, i) => (
            <span key={s.id}>
              <button className="mx-link" style={{ fontSize: 12.5, color: "#6D28D9" }} onClick={() => setSelected(s.id)}>
                {mxLabel(s)}
              </button>
              {i < missingDirection.length - 1 ? "," : ""}
            </span>
          ))}
        </div>
      )}

      {/* ── Tray ── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>{trayHeading(signals.length, unplaced.length)}</span>
          <span style={{ fontSize: 12, color: "#6B7280" }}>
            {signals.length === 0
              ? "Add signals on the Signals page."
              : unplaced.length
                ? "Drag one onto the grid, or tap it and then tap where it belongs."
                : critical.length < 2 && !lockAxes
                  ? "Move at least two into the top-right corner to shape your four futures."
                  : ""}
          </span>
        </span>
        {unplaced.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {unplaced.map((s) => {
              const ok = hasPoles(s);
              const on = armed === s.id;
              return (
                <button
                  key={s.id}
                  disabled={!ok}
                  title={ok ? undefined : "Name both ends of this signal on Signals first."}
                  onPointerDown={(e) => ok && onPointerDown(e, s.id, true)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onClick={() => {
                    if (takeClick()) setArmed(on ? null : s.id);
                  }}
                  aria-pressed={on}
                  style={{
                    display: "inline-flex",
                    alignItems: strongestBy[s.id] ? "flex-start" : "center",
                    gap: 7,
                    padding: strongestBy[s.id] ? "7px 12px" : "6px 11px",
                    borderRadius: strongestBy[s.id] ? 12 : 999,
                    maxWidth: 340,
                    textAlign: "left",
                    fontFamily: "inherit",
                    fontSize: 12.5,
                    cursor: ok ? "grab" : "not-allowed",
                    opacity: ok ? 1 : 0.5,
                    background: on ? "#1E1B2E" : "#fff",
                    color: on ? "#fff" : "#1E1B2E",
                    border: `1px solid ${on ? "#1E1B2E" : "#E5E7EB"}`,
                    touchAction: "none",
                    userSelect: "none",
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: 999, background: catColor(s), flexShrink: 0, marginTop: strongestBy[s.id] ? 4 : 0 }}></span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span style={{ lineHeight: 1.35 }}>{mxLabel(s)}</span>
                    {strongestBy[s.id] && (
                      <span style={{ fontSize: 11, lineHeight: 1.35, color: on ? "#D1D5DB" : "#6B7280" }}>e.g. {strongestBy[s.id]!.ev.title}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {unplaced.some((s) => !hasPoles(s)) && (
          <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: "#92400E" }}>
            {(() => {
              const n = unplaced.filter((s) => !hasPoles(s)).length;
              return `${n} greyed-out ${n === 1 ? "signal needs" : "signals need"} both ends named before ${n === 1 ? "it" : "they"} can be placed.`;
            })()}
            {onNavigate && (
              <button className="mx-link" onClick={() => onNavigate("/signals")}>
                Name them on Signals →
              </button>
            )}
          </span>
        )}
        {armed && sigBy[armed] && (
          <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: "#C2410C" }}>
            Now tap the grid where &ldquo;{sigBy[armed].title}&rdquo; belongs.
            <button className="mx-link" onClick={() => placeInMiddle(armed)}>
              Place in the middle (then use arrow keys)
            </button>
            <button className="mx-link" style={{ color: "#6B7280" }} onClick={() => setArmed(null)}>
              Cancel
            </button>
          </span>
        )}
        <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: "#6B7280", flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <span style={{ width: 12, height: 12, borderRadius: 999, background: "#6B7280", boxShadow: "0 0 0 2px #fff, 0 0 0 3.5px #6B7280" }}></span>One of the two that shape your futures
          </span>
          {anyOld && (
            <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <span style={{ width: 12, height: 12, borderRadius: 999, border: "1.5px dashed #6B7280", boxSizing: "border-box" }}></span>From an earlier version. Drag to confirm.
            </span>
          )}
        </div>
      </div>

      {/* ── The two axes ── */}
      <section style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid #F3F4F6", paddingTop: 16 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>The two that shape your futures</span>
          <span style={{ fontSize: 12, color: "#9CA3AF" }}>Each end is named, and shown by a real event, so every future has a headline.</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 10 }}>
          <MXAxisCard n={1} sig={ax[0]} events={events} headlines={headlines} api={api} onNavigate={onNavigate} />
          <MXAxisCard n={2} sig={ax[1]} events={events} headlines={headlines} api={api} onNavigate={onNavigate} />
        </div>
        {shared.length > 0 && (
          <div style={{ fontSize: 12, color: "#92400E", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 8, padding: "8px 10px", lineHeight: 1.5 }}>
            {shared.length === 1 ? "One event pulls" : shared.length + " events pull"} on both ({shared.map((e) => e.title).join("; ")}). Check the two are independent. If they always move together, your four futures collapse into two.
          </div>
        )}
      </section>

      {ax.length === 2 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>Your four futures</span>
            <span style={{ fontSize: 12, color: "#9CA3AF" }}>What the front page looks like in each. No future is more likely than another.</span>
          </div>
          <MXWorlds x={ax[0]} y={ax[1]} events={events} headlines={headlines} onBuildScenarios={build} buildLabel={buildLabel} />
        </section>
      )}

    </div>
  );
}
