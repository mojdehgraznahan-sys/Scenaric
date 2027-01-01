"use client";

// Shared Matrix pieces (Matrix v4, 2026-12-26). Moved here, unchanged, from MatrixV2.tsx (the v2/v3
// two-question Matrix, now deleted) because MatrixV4 still uses them: the force/event shapes, the
// category colours and mx-* styles, and the two cards under the grid — the axis cards (each end
// shown by a real event) and the four futures.
import * as React from "react";
import type { SteepCategory } from "@/lib/types";
import { strongestEvent } from "@/lib/strongest-event";

export interface MxForce {
  id: string;
  title: string;
  /** The signal as a plain question (0080), shown instead of the title when set. */
  question?: string | null;
  body: string;
  category: SteepCategory;
  poles: [string, string];
  poleAliases?: Record<string, "a" | "b">;
}

export interface MxEventLink {
  sigId: string;
  side?: "a" | "b";
  toward?: string;
}

export interface MxEvent {
  id: string;
  title: string;
  body?: string;
  category: SteepCategory;
  status: "observed" | "possible";
  date: string;
  likelihood?: "Low" | "Medium" | "High" | null;
  impact?: number | null;
  wildcard?: boolean;
  precursor?: string | null;
  source?: string | null;
  indicatorId?: string | null;
  links: MxEventLink[];
}

export const MX_CAT: Record<string, [string, string]> = { Social: ["#F5F3FF", "#8B5CF6"], Technology: ["#EFF6FF", "#3B82F6"], Economic: ["#ECFDF5", "#10B981"], Ecological: ["#F0FDFA", "#14B8A6"], Political: ["#FEF2F2", "#EF4444"] };

const MX_CSS = `
.mx-root{font-family:var(--font-sans,"Geist",ui-sans-serif,system-ui,sans-serif);color:#1E1B2E}
.mx-root a{color:#C2410C}.mx-root a:hover{color:#9A3412}
.mx-mono{font-family:var(--font-mono,"Geist Mono",ui-monospace,Menlo,monospace);letter-spacing:.06em}
.mx-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:8px;font-family:inherit;font-size:12.5px;font-weight:500;line-height:1;padding:9px 13px;cursor:pointer;border:1px solid transparent;white-space:nowrap}
.mx-btn:disabled{opacity:.45;cursor:not-allowed}
.mx-btn-sm{padding:6px 10px;font-size:12px}
.mx-btn-primary{background:#F97316;color:#fff}.mx-btn-primary:hover:not(:disabled){background:#EA580C}
.mx-btn-ghost{background:#fff;color:#374151;border-color:#E5E7EB}.mx-btn-ghost:hover:not(:disabled){background:#F9FAFB}
.mx-btn-soft{background:#FFF7ED;color:#C2410C;border-color:#FED7AA}.mx-btn-soft:hover:not(:disabled){background:#FFEDD5}
.mx-link{background:none;border:none;padding:0;color:#C2410C;font-family:inherit;font-size:12px;font-weight:500;cursor:pointer}
.mx-link:hover{color:#9A3412;text-decoration:underline}
.mx-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:500;white-space:nowrap}
.mx-badge-High{background:#FFF7ED;color:#C2410C}.mx-badge-Medium{background:#FFFBEB;color:#B45309}.mx-badge-Low{background:#ECFDF5;color:#065F46}
.mx-seg{display:flex;padding:3px;background:#F3F4F6;border-radius:9px;gap:2px;flex-wrap:wrap}
.mx-seg button{flex:1;border:none;cursor:pointer;padding:7px 10px;border-radius:7px;font-family:inherit;font-size:12px;font-weight:500;background:transparent;color:#6B7280;white-space:nowrap}
.mx-seg button[aria-pressed="true"]{background:#fff;color:#1E1B2E;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.mx-card{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:14px}
.mx-q-row{display:grid;grid-template-columns:8px minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;text-align:left;background:#fff;border:none;border-top:1px solid #F3F4F6;padding:9px 10px;font-family:inherit;cursor:pointer;color:#1E1B2E}
.mx-q-row:first-child{border-top:none}.mx-q-row:hover{background:#FAFAF9}.mx-q-row[aria-current="true"]{background:#FFF7ED}
.mx-q-title{font-size:12.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mx-tabs{display:flex;gap:4px;flex-wrap:wrap}.mx-tabs button{border:1px solid transparent;background:none;border-radius:999px;padding:4px 10px;font-family:inherit;font-size:12px;font-weight:500;color:#6B7280;cursor:pointer}
.mx-tabs button[aria-pressed="true"]{background:#1E1B2E;color:#fff}.mx-tabs button:hover:not([aria-pressed="true"]){background:#F3F4F6}
.mx-dot{transition:left .45s cubic-bezier(.2,.7,.2,1),top .45s cubic-bezier(.2,.7,.2,1)}
@media (prefers-reduced-motion: reduce){.mx-dot{transition:none}}
.mx-skel{border-radius:9px;border:1px solid #E5E7EB;background:linear-gradient(90deg,#F3F4F6,#FAFAFA,#F3F4F6);background-size:200% 100%;animation:mx-skel-pulse 1.4s ease-in-out infinite}
@keyframes mx-skel-pulse{0%{background-position:200% 0}100%{background-position:-200% 0}}
@media (prefers-reduced-motion: reduce){.mx-skel{animation:none}}
`;

export function mxUseCss() {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- verbatim name from the standalone file
  React.useEffect(() => {
    if (document.getElementById("mx-css")) return;
    const s = document.createElement("style");
    s.id = "mx-css";
    s.textContent = MX_CSS;
    document.head.appendChild(s);
  }, []);
}

export const mxPole = (sig: MxForce | undefined, side: "a" | "b"): string => ((sig && sig.poles) || ["Low", "High"])[side === "a" ? 0 : 1];

function mxSide(sig: MxForce, link: MxEventLink): "a" | "b" {
  if (link.side) return link.side;
  const p = sig.poles || [],
    t = (link.toward || "").toLowerCase();
  if (p[0] && t === p[0].toLowerCase()) return "a";
  if (p[1] && t === p[1].toLowerCase()) return "b";
  if (sig.poleAliases && link.toward && sig.poleAliases[link.toward]) return sig.poleAliases[link.toward];
  return "b";
}

// Events usable as headlines: linked to the force, never wildcards (they sit off the matrix).
export function mxEvents(sig: MxForce, events: MxEvent[], side?: "a" | "b"): MxEvent[] {
  const out = events.filter((e) => !e.wildcard && (e.links || []).some((l) => l.sigId === sig.id && (!side || mxSide(sig, l) === side)));
  return out.sort((x, y) => (y.impact || 0) - (x.impact || 0) || (x.status === "possible" ? -1 : 1));
}

/** What a signal is called on the Matrix: its question when it has one, else its title. */
export const mxLabel = (sig: Pick<MxForce, "title" | "question">): string => sig.question || sig.title;

/**
 * The one event that makes this signal concrete while placing it (Phase 7 of the signals/events
 * plan): an end's chosen headline, else the highest impact, else one that happened. Null when it
 * has no events yet.
 */
export function mxStrongestEvent(sig: MxForce, events: MxEvent[], headlines: Record<string, string>): { ev: MxEvent; side: "a" | "b" } | null {
  const candidates = events.flatMap((e) =>
    (e.links || [])
      .filter((l) => l.sigId === sig.id)
      .slice(0, 1)
      .map((l) => ({ id: e.id, title: e.title, status: e.status, impact: e.impact, wildcard: e.wildcard, side: mxSide(sig, l), ev: e }))
  );
  const picked = strongestEvent(candidates, new Set([headlines[sig.id + ":a"], headlines[sig.id + ":b"]].filter(Boolean)));
  return picked ? { ev: picked.ev, side: picked.side } : null;
}

export function MXChip({ cat, small }: { cat: SteepCategory; small?: boolean }) {
  const c = MX_CAT[cat] || ["#F3F4F6", "#6B7280"];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", padding: small ? "1px 7px" : "2px 9px", borderRadius: 999, background: c[0], color: c[1], border: `1px solid ${c[1]}40`, fontSize: small ? 10.5 : 11.5, fontWeight: 500, whiteSpace: "nowrap" }}>
      {cat}
    </span>
  );
}
function MXEvDot({ ev, size = 10 }: { ev: MxEvent; size?: number }) {
  const possible = ev.status === "possible";
  return <span style={{ display: "inline-block", width: size, height: size, borderRadius: 999, flexShrink: 0, boxSizing: "border-box", background: possible ? "#fff" : "#1E1B2E", border: possible ? "1.5px dashed #F97316" : "none" }}></span>;
}
function MXMeta({ ev }: { ev: MxEvent }) {
  const possible = ev.status === "possible";
  return (
    <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <span className="mx-mono" style={{ fontSize: 9.5, color: "#9CA3AF" }}>
        {possible ? "COULD HAPPEN · " : "HAPPENED · "}
        {(ev.date || "").toUpperCase()}
      </span>
      {possible && ev.likelihood && (
        <span className={"mx-badge mx-badge-" + ev.likelihood} style={{ fontSize: 10, padding: "1px 6px" }}>
          {ev.likelihood}
        </span>
      )}
    </span>
  );
}
// A headline card: one event, or an empty slot naming the pole.
function MXHeadline({ ev, pole, dir, onCycle, count, emptyText }: { ev?: MxEvent; pole: string; dir: "a" | "b"; onCycle?: () => void; count: number; emptyText?: string }) {
  return (
    <div style={{ border: ev ? "1px solid #E5E7EB" : "1px dashed #E5E7EB", background: "#fff", borderRadius: 10, padding: "10px 11px", display: "flex", flexDirection: "column", gap: 6, minWidth: 0, flex: 1 }}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: "#374151" }}>
          {dir === "a" ? "← " : ""}
          {pole}
          {dir === "b" ? " →" : ""}
        </span>
        {ev && count > 1 && onCycle && (
          <button className="mx-link" style={{ fontSize: 11 }} onClick={onCycle} title="Show another event">
            Another ({count})
          </button>
        )}
      </span>
      {ev ? (
        <>
          <span style={{ display: "flex", gap: 7, alignItems: "flex-start" }}>
            <span style={{ paddingTop: 4, display: "flex" }}>
              <MXEvDot ev={ev}></MXEvDot>
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35, textWrap: "pretty" }}>{ev.title}</span>
          </span>
          <MXMeta ev={ev}></MXMeta>
        </>
      ) : (
        <span style={{ fontSize: 12, color: "#9CA3AF", lineHeight: 1.45 }}>{emptyText || "No event yet."}</span>
      )}
    </div>
  );
}

// The two that shape your futures: each end named and shown by a real event.
export function MXAxisCard({ n, sig, events, headlines, api, onNavigate }: { n: 1 | 2; sig?: MxForce; events: MxEvent[]; headlines: Record<string, string>; api: { setHeadline: (sigId: string, side: "a" | "b", eventId: string) => void | Promise<void> }; onNavigate?: (path: string) => void }) {
  if (!sig)
    return (
      <div style={{ border: "1px dashed #E5E7EB", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span className="mx-mono" style={{ fontSize: 10, color: "#9CA3AF" }}>
          AXIS {n} · {n === 1 ? "HORIZONTAL" : "VERTICAL"}
        </span>
        <span style={{ fontSize: 12.5, color: "#6B7280" }}>Pick one from the top-right corner of the grid.</span>
      </div>
    );
  const end = (side: "a" | "b") => {
    const list = mxEvents(sig, events, side);
    const chosen = list.find((e) => e.id === headlines[sig.id + ":" + side]) || list[0];
    const cycle = () => {
      const i = list.indexOf(chosen);
      const next = list[(i + 1) % list.length];
      if (next) api.setHeadline(sig.id, side, next.id);
    };
    return <MXHeadline ev={chosen} pole={mxPole(sig, side)} dir={side} count={list.length} onCycle={cycle} emptyText="No event yet. A future without a headline is hard to picture."></MXHeadline>;
  };
  return (
    <div className="mx-card" style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span className="mx-mono" style={{ fontSize: 10, color: "#9CA3AF" }}>
          AXIS {n} · {n === 1 ? "HORIZONTAL" : "VERTICAL"}
        </span>
        <MXChip cat={sig.category} small></MXChip>
      </span>
      <span style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.3 }}>{sig.title}</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {end("a")}
        {end("b")}
      </div>
      {(!mxEvents(sig, events, "a").length || !mxEvents(sig, events, "b").length) && onNavigate && (
        <button className="mx-link" style={{ alignSelf: "flex-start" }} onClick={() => onNavigate("/signals")}>
          Add events on Signals →
        </button>
      )}
    </div>
  );
}

// Four worlds: each quadrant's "front page" = the headline event at each of its two axis ends.
export function MXWorlds({ x, y, events, headlines, onBuildScenarios, buildLabel }: { x: MxForce; y: MxForce; events: MxEvent[]; headlines: Record<string, string>; onBuildScenarios?: () => void; buildLabel?: string }) {
  const pick = (sig: MxForce, side: "a" | "b") => {
    const list = mxEvents(sig, events, side);
    return list.find((e) => e.id === headlines[sig.id + ":" + side]) || list[0];
  };
  const more = (sig: MxForce, side: "a" | "b", chosen?: MxEvent) => Math.max(0, mxEvents(sig, events, side).length - (chosen ? 1 : 0));
  const cell = (xs: "a" | "b", ys: "a" | "b") => {
    const hx = pick(x, xs),
      hy = pick(y, ys);
    const extra = more(x, xs, hx) + more(y, ys, hy);
    return (
      <div key={xs + ys} style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 13, display: "flex", flexDirection: "column", gap: 9, minWidth: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 }}>
          {mxPole(x, xs)} <span style={{ color: "#9CA3AF", fontWeight: 400 }}>×</span> {mxPole(y, ys)}
        </span>
        <span className="mx-mono" style={{ fontSize: 9.5, color: "#9CA3AF" }}>
          FRONT PAGE
        </span>
        {[hx, hy].map((h, i) =>
          h ? (
            <span key={i} style={{ display: "flex", gap: 7, alignItems: "flex-start", borderTop: i ? "1px solid #F3F4F6" : "none", paddingTop: i ? 8 : 0 }}>
              <span style={{ paddingTop: 4, display: "flex" }}>
                <MXEvDot ev={h}></MXEvDot>
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.35, textWrap: "pretty" }}>{h.title}</span>
                <MXMeta ev={h}></MXMeta>
              </span>
            </span>
          ) : (
            <span key={i} style={{ fontSize: 12, color: "#9CA3AF" }}>
              No headline for &quot;{mxPole(i ? y : x, i ? ys : xs)}&quot; yet.
            </span>
          )
        )}
        {extra > 0 && (
          <span style={{ fontSize: 11, color: "#6B7280" }}>
            +{extra} more {extra === 1 ? "event" : "events"} pulling this way
          </span>
        )}
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 10 }}>
        {cell("a", "b")}
        {cell("b", "b")}
        {cell("a", "a")}
        {cell("b", "a")}
      </div>
      {onBuildScenarios && (
        <button className="mx-btn mx-btn-primary" style={{ alignSelf: "flex-start" }} onClick={onBuildScenarios}>
          {buildLabel || "Build my four futures →"}
        </button>
      )}
    </div>
  );
}

