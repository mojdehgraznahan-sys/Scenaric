"use client";

// Shared decision-layer UI (design/2026-10-05/01-shared-decision-layer/PROMPTS.md, Prompt 4 —
// "Port components/decision-ui.jsx as-is... Swap only the data access, not the markup or the
// styles."). Ported from the reference HTML's DcSpark/DcTrend/DcScenarioDots/DcActionCard/
// DcBriefing block verbatim for markup/styling; data access is swapped from the mockup's
// globals (window.FM_DATA.scenarios, window.DecisionModel, window.FM_DECISIONS) to explicit
// props, so every id a caller passes in is already resolved to a name/color before it reaches
// here — this file never renders a raw id as a fallback.
//
// `dcAct` is NOT ported: the mockup's version mutated a localStorage-backed
// window.DecisionStore directly. The real equivalent is useDecisions(projectId).actOnCard,
// which a caller passes in as this file's `onAct` prop — DcActionCard itself stays agnostic
// to how accepting/deferring/dismissing a card is actually persisted.
import { useStore } from "@/lib/store";
import { Term } from "@/components/term";
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import type { Database } from "@/lib/supabase/types";
import type { LikelihoodLevel, StorylinePhase } from "@/lib/decision-model";
import type { DecisionsData } from "@/lib/actions/decisions";
import { buildBriefing, EMPTY_BRIEF_REASON, type BriefAudience } from "@/lib/briefing";
import { sendBriefing } from "@/lib/actions/briefing";
import { listProjectTeam, type TeamMember } from "@/lib/actions/team";

// Shared by Monitoring (tracked events, storyline progress bar) and Strategy (route moves,
// Phase B.1's "show the linked event's storyline phase inline" fix) — one label set, not two.
// Inlined from the old Storyline page's DEFAULT_COLUMN_LABELS (storyline/data.ts, deleted
// along with that page) — this is the only surviving consumer.
export const PHASE_LABEL: Record<StorylinePhase, string> = {
  precursors: "Precursors",
  catalysts: "Catalysts",
  first_order: "First-order effects",
  second_order: "Second-order",
  realized: "Scenario realized",
};

export type ActionCardRow = Database["public"]["Tables"]["action_cards"]["Row"];
export type RouteMoveRow = Database["public"]["Tables"]["route_moves"]["Row"];

export interface ScenarioLite {
  id: string;
  name: string;
  color: string | null;
}

// Route swimlane display constants — shared by Strategy's full swimlane and Home's miniature
// one (design/2026-10-05/04-home-ceo-view/PROMPTS.md Prompt 2's "Route to {target} (mini)").
export const ROUTE_LANES: { id: RouteMoveRow["lane"]; name: string; sub: string }[] = [
  { id: "noregret", name: "No-regret", sub: "Do now. Pays off in all four futures." },
  { id: "shaping", name: "Shaping", sub: "Make the events that lead to the target more likely." },
  { id: "hedge", name: "Hedges", sub: "Held in reserve. Triggered if another future gains ground." },
];
export const ROUTE_HORIZONS: RouteMoveRow["horizon"][] = ["now", "2027", "2028", "2029_30"];
export const ROUTE_HORIZON_LABEL: Record<RouteMoveRow["horizon"], string> = { now: "Now", "2027": "2027", "2028": "2028", "2029_30": "2029–30" };

export const ROUTE_MOVE_STATUS_STYLE: Record<RouteMoveRow["status"], { bg: string; fg: string }> = {
  active: { bg: "#ECFDF5", fg: "#065F46" },
  planned: { bg: "#F3F4F6", fg: "#374151" },
  held: { bg: "#F9FAFB", fg: "#6B7280" },
  armed: { bg: "#FFFBEB", fg: "#B45309" },
  paused: { bg: "#EFF6FF", fg: "#1D4ED8" },
};

// Same fallback discipline as resolveEvidenceTitleForEvent below (never a raw id) — Home's
// "Pulling off course: {event}" line needs this too.
export function titleForTrackedEvent(tracked: { eventId: string; title: string }[], eventId: string): string {
  return tracked.find((t) => t.eventId === eventId)?.title ?? "an untitled event";
}

const dcMono: React.CSSProperties = { fontFamily: "var(--font-mono)", fontSize: 11, color: "#9CA3AF", letterSpacing: ".02em" };

// The reference HTML's `.badge`/`.badge-high`/`.btn`/`.card` classes are mockup-only global
// CSS — this app's real styling moved those to Tailwind + the shared <Button> component
// (src/components/ui/button.tsx's own comment: "Variants reproduce the prototype's .btn-*
// styles exactly, now as Tailwind utilities") and hand-rolled badge classNames per component
// (e.g. page-monitoring.tsx's status pill), not a shared `.badge` class. DcBadge below follows
// that same hand-rolled convention rather than a nonexistent className.
function DcBadge({ bg, fg, children }: { bg: string; fg: string; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]"
      style={{ background: bg, color: fg }}
    >
      {children}
    </span>
  );
}

export function DcSpark({ hist, color }: { hist: LikelihoodLevel[]; color: string }) {
  const w = 84;
  const h = 22;
  const step = w / (hist.length - 1);
  const y = (v: number) => h - 2 - (v / 4) * (h - 4);
  let d = `M0 ${y(hist[0])}`;
  hist.forEach((v, i) => {
    if (i) d += ` H${i * step} V${y(v)}`;
  });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }} aria-hidden="true">
      {[1, 2, 3].map((l) => (
        <line key={l} x1="0" x2={w} y1={y(l)} y2={y(l)} stroke="#F3F4F6" />
      ))}
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" />
      <circle cx={w - 1.5} cy={y(hist[hist.length - 1])} r="2.2" fill={color} />
    </svg>
  );
}

// `checked` false means no news scan has looked at this event yet, so an unchanged level is
// only its starting estimate — say "Not checked yet" rather than implying it was confirmed
// stable.
export function DcTrend({ hist, checked = true }: { hist: LikelihoodLevel[]; checked?: boolean }) {
  const last = hist[hist.length - 1];
  const delta = last - hist[0];
  const occurredNow = last === 4 && hist[0] < 4;
  const tone = occurredNow
    ? { fg: "#1E1B2E", bg: "#F3F4F6", txt: "Occurred" }
    : delta > 0
      ? { fg: "#B45309", bg: "#FFFBEB", txt: "Rising" }
      : delta < 0
        ? { fg: "#1D4ED8", bg: "#EFF6FF", txt: "Falling" }
        : { fg: "#6B7280", bg: "#F9FAFB", txt: last === 4 ? "Occurred" : checked ? "Stable" : "Not checked yet" };
  return <DcBadge bg={tone.bg} fg={tone.fg}>{tone.txt}</DcBadge>;
}

export function DcScenarioDots({ scenarioIds, targetId, scenarios }: { scenarioIds: string[]; targetId: string | null; scenarios: ScenarioLite[] }) {
  const byId = React.useMemo(() => new Map(scenarios.map((s) => [s.id, s])), [scenarios]);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {scenarioIds.map((id) => {
        const s = byId.get(id);
        if (!s) return null;
        const isTarget = id === targetId;
        return (
          <span
            key={id}
            title={s.name}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              color: "#374151",
              padding: "2px 6px",
              borderRadius: 999,
              border: "1px solid " + (isTarget ? s.color ?? "#E5E7EB" : "#E5E7EB"),
              background: isTarget ? "#fff" : "#FAFAFA",
              fontWeight: isTarget ? 600 : 400,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: 999, background: s.color ?? "#9CA3AF" }} />
            {s.name}
          </span>
        );
      })}
    </div>
  );
}

// Mockup's .badge-high/.badge-mid/.badge-low colors, inlined (see DcBadge above).
const dcUrgencyTone: Record<ActionCardRow["urgency"], { bg: string; fg: string }> = {
  urgent: { bg: "#FFF7ED", fg: "#C2410C" },
  high: { bg: "#FFFBEB", fg: "#B45309" },
  medium: { bg: "#ECFDF5", fg: "#065F46" },
};
const dcUrgencyLabel: Record<ActionCardRow["urgency"], string> = { urgent: "Urgent", high: "High", medium: "Medium" };
const dcAudienceLabel: Record<ActionCardRow["audience"], string> = { ceo: "CEO", cso: "CSO" };

export interface DcActionCardProps {
  card: ActionCardRow;
  status: ActionCardRow["status"];
  /** Already resolved — the evidence event/discovery's title, or null. Never a raw id. */
  evidenceTitle: string | null;
  scenario: ScenarioLite | null;
  onAct?: (card: ActionCardRow, status: ActionCardRow["status"]) => void;
  compact?: boolean;
  /** Strategy's owner/due-date Accept popover (no reference markup for this — new UI, not a
   *  porting gap). When given, replaces the plain Accept button; Defer/Dismiss stay as-is. */
  acceptControl?: (card: ActionCardRow) => React.ReactNode;
}

export function DcActionCard({ card, status, evidenceTitle, scenario, onAct, compact, acceptControl }: DcActionCardProps) {
  const done = status !== "pending";
  return (
    <div
      style={{
        border: "1px solid #E5E7EB",
        borderRadius: 10,
        padding: 14,
        background: done ? "#FAFAFA" : "#fff",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        opacity: status === "dismissed" ? 0.6 : 1,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <DcBadge bg={dcUrgencyTone[card.urgency].bg} fg={dcUrgencyTone[card.urgency].fg}>
          {dcUrgencyLabel[card.urgency]}
        </DcBadge>
        <span style={dcMono}>{card.trigger_kind.replace(/_/g, " ")}</span>
        <span style={{ ...dcMono, marginLeft: "auto" }}>For {dcAudienceLabel[card.audience]}</span>
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E", lineHeight: 1.35 }}>{card.title}</div>
      {!compact && <div style={{ fontSize: 12.5, color: "#4B5563", lineHeight: 1.55 }}>{card.body}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11.5, color: "#6B7280" }}>
        {scenario && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: scenario.color ?? "#9CA3AF" }} />
            {scenario.name}
          </span>
        )}
        {evidenceTitle && <span>· Evidence: {evidenceTitle}</span>}
      </div>
      {onAct &&
        (done ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: "#6B7280" }}>
            <span>{status === "accepted" ? "Accepted · added to route" : status === "deferred" ? "Deferred to next review" : "Dismissed"}</span>
            <Button variant="ghost" size="sm" onClick={() => onAct(card, "pending")}>
              Undo
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 6 }}>
            {acceptControl ? (
              acceptControl(card)
            ) : (
              <Button variant="primary" size="sm" onClick={() => onAct(card, "accepted")}>
                Accept
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => onAct(card, "deferred")}>
              Defer
            </Button>
            <Button variant="ghost" size="sm" className="border-none" onClick={() => onAct(card, "dismissed")}>
              Dismiss
            </Button>
          </div>
        ))}
    </div>
  );
}

export interface DcBriefingProps {
  onClose: () => void;
  projectId: string;
  projectName: string;
  data: DecisionsData;
  scenarios: ScenarioLite[];
}

// The executive briefing (CEO / CSO brief). Content comes from buildBriefing (src/lib/briefing.ts)
// so the window and the email say the same thing. Send (2026-12-27, beta feedback) is real now:
// you choose who gets it (only you by default), it's disabled until the brief has something to
// say, and it only sends when clicked; nothing goes out on a schedule.
export function DcBriefing({ onClose, projectId, projectName, data, scenarios }: DcBriefingProps) {
  const [audience, setAudience] = React.useState<BriefAudience>("CEO");
  const brief = React.useMemo(() => buildBriefing(data, scenarios, audience), [data, scenarios, audience]);

  const [team, setTeam] = React.useState<TeamMember[] | null>(null);
  const [teamError, setTeamError] = React.useState(false);
  const [to, setTo] = React.useState<Set<string>>(new Set());
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [sendResult, setSendResult] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    let live = true;
    listProjectTeam(projectId)
      .then((members) => {
        if (!live) return;
        setTeam(members);
        // Only you, by default.
        setTo(new Set(members.filter((m) => m.isCurrentUser).map((m) => m.id)));
      })
      .catch((err) => {
        console.error("[briefing] failed to load the team", err);
        if (live) setTeamError(true);
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  const chosen = (team ?? []).filter((m) => to.has(m.id));
  const toggle = (id: string) => {
    setSendResult(null);
    setTo((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  // The read-only sample never sends email.
  const isSample = useStore().isSampleProject;
  const canSend = !isSample && brief.hasContent && chosen.length > 0 && !sending;

  const send = async () => {
    setSending(true);
    setSendResult(null);
    try {
      const res = await sendBriefing(projectId, audience, chosen.map((m) => m.id));
      setSendResult(res.ok ? { ok: true, text: `Sent the ${audience} brief to ${res.sent} ${res.sent === 1 ? "person" : "people"}.` } : { ok: false, text: res.error });
    } catch (err) {
      console.error("[briefing] send failed", err);
      setSendResult({ ok: false, text: "Couldn't send the brief. Try again in a moment." });
    } finally {
      setSending(false);
    }
  };

  const H = ({ children }: { children: React.ReactNode }) => <div style={{ ...dcMono, margin: "20px 0 8px", color: "#6B7280" }}>{children}</div>;
  const nameOf = (m: TeamMember) => (m.isCurrentUser ? "you" : m.name || m.email);

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 100, display: "flex", justifyContent: "center", padding: "32px 20px", overflowY: "auto" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-xl border border-border bg-card shadow-card slide-up"
        style={{ maxWidth: 720, width: "100%", padding: 0, alignSelf: "flex-start" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", borderBottom: "1px solid #E5E7EB", flexWrap: "wrap" }}>
          <div style={{ display: "flex", border: "1px solid #E5E7EB", borderRadius: 8, overflow: "hidden" }}>
            {(["CEO", "CSO"] as const).map((x) => (
              <button
                key={x}
                onClick={() => {
                  setAudience(x);
                  setSendResult(null);
                }}
                style={{ border: "none", padding: "6px 12px", fontSize: 12.5, fontWeight: 500, cursor: "pointer", background: audience === x ? "#1E1B2E" : "#fff", color: audience === x ? "#fff" : "#374151" }}
              >
                {x} brief
              </button>
            ))}
          </div>
          <Button variant="primary" size="sm" style={{ marginLeft: "auto" }} disabled={!canSend} onClick={() => void send()}>
            {sending ? "Sending…" : chosen.length > 1 ? `Send to ${chosen.length} people` : "Send"}
          </Button>
          <button aria-label="Close" onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6B7280" }}>
            <Icons.X size={16} />
          </button>
        </div>

        {/* Recipients, and why Send is disabled when it is */}
        <div style={{ padding: "10px 20px", borderBottom: "1px solid #E5E7EB", display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#374151" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span style={{ color: "#6B7280" }}>To:</span>
            {teamError ? (
              <span style={{ color: "#B91C1C" }}>Couldn&apos;t load your team.</span>
            ) : !team ? (
              <span style={{ color: "#9CA3AF" }}>Loading…</span>
            ) : chosen.length === 0 ? (
              <span style={{ color: "#92400E" }}>Nobody yet</span>
            ) : (
              <span>{chosen.map(nameOf).join(", ")}</span>
            )}
            {team && team.length > 0 && (
              <button onClick={() => setPickerOpen((o) => !o)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", color: "#C2410C", fontWeight: 500 }}>
                {pickerOpen ? "Done" : "Change"}
              </button>
            )}
          </div>
          {pickerOpen && team && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 26 }}>
              {team.map((m) => (
                <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input type="checkbox" checked={to.has(m.id)} onChange={() => toggle(m.id)} />
                  <span>
                    {m.name || m.email}
                    {m.isCurrentUser ? " (you)" : ""} <span style={{ color: "#9CA3AF" }}>{m.name ? m.email : ""}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {isSample ? (
            <span style={{ color: "#92400E" }}>Sending is off in the sample project. Make your own copy to send briefs.</span>
          ) : (
            !brief.hasContent && <span style={{ color: "#92400E" }}>{EMPTY_BRIEF_REASON}</span>
          )}
          {sendResult && (
            <span role="status" style={{ color: sendResult.ok ? "#047857" : "#B91C1C" }}>
              {sendResult.ok && <Icons.Check size={12} />} {sendResult.text}
            </span>
          )}
          <span style={{ fontSize: 11.5, color: "#9CA3AF" }}>
            Only sent when you click Send. The digest email is separate: it&apos;s off unless you turn it on in Settings › AI Analyst.
          </span>
        </div>

        <div style={{ padding: "24px 28px 28px" }}>
          <div style={dcMono}>{projectName}</div>
          <h2 style={{ margin: "6px 0 8px", fontSize: 22, fontWeight: 600, letterSpacing: "-0.015em", lineHeight: 1.25 }}>{brief.headline}</h2>
          {(brief.weakened || brief.gainingAgainst) && (
            <div style={{ fontSize: 13.5, color: "#374151", lineHeight: 1.6, marginBottom: 4 }}>
              {brief.weakened && (
                <div>
                  <b>Weakened:</b> {brief.weakened}
                </div>
              )}
              {brief.gainingAgainst && (
                <div>
                  <b>Gaining against you:</b> {brief.gainingAgainst}
                </div>
              )}
            </div>
          )}
          <div style={{ fontSize: 13.5, color: "#4B5563", lineHeight: 1.6 }}>{brief.summary}</div>
          <H>Decisions needed</H>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {brief.decisions.length ? (
              brief.decisions.map((a) => (
                <div key={a.id} style={{ display: "grid", gridTemplateColumns: "70px 1fr", gap: 10, fontSize: 13.5, lineHeight: 1.5 }}>
                  <span style={{ alignSelf: "start", justifySelf: "start" }}>
                    <DcBadge bg={dcUrgencyTone[a.urgency].bg} fg={dcUrgencyTone[a.urgency].fg}>
                      {dcUrgencyLabel[a.urgency]}
                    </DcBadge>
                  </span>
                  <div>
                    <b>{a.title}.</b> <span style={{ color: "#4B5563" }}>{a.body}</span>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ fontSize: 13, color: "#6B7280" }}>Nothing pending. All recommendations have been handled in Strategy.</div>
            )}
          </div>
          <H>What moved</H>
          {brief.movers.length === 0 && <div style={{ fontSize: 13, color: "#6B7280" }}>No evidence changes yet.</div>}
          {brief.movers.map((m) => (
            <div key={m.eventId} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, padding: "8px 0", borderTop: "1px solid #F3F4F6", fontSize: 13 }}>
              <div>
                <div style={{ fontWeight: 500 }}>{m.title}</div>
                <div style={{ color: "#6B7280", fontSize: 12, marginTop: 2 }}>
                  {m.cite} <i>({m.sourceTitle}, {new Date(m.observedAt).toLocaleDateString()})</i>
                </div>
              </div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "#374151", whiteSpace: "nowrap" }}>
                {m.from} → {m.to}
              </div>
            </div>
          ))}
          <H>
            Scenario <Term id="momentum">momentum</Term>
          </H>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
            {brief.momentum.map((s) => (
              <div key={s.id} style={{ border: "1px solid " + (s.isTarget ? (s.color ?? "#E5E7EB") : "#E5E7EB"), borderRadius: 8, padding: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: s.color ?? "#9CA3AF" }} />
                  {s.name}
                </div>
                <div style={{ fontSize: 12, color: "#6B7280", marginTop: 3 }}>
                  {s.label}
                  {s.isTarget ? " · target" : ""}
                </div>
              </div>
            ))}
          </div>
          {brief.revision && (
            <>
              <H>Pending revision to strategy</H>
              {brief.revision.map((r, i) => (
                <div key={i} style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 4 }}>
                  <b>{r.kind}:</b> {r.text}
                </div>
              ))}
            </>
          )}
          <div style={{ marginTop: 22, paddingTop: 12, borderTop: "1px solid #E5E7EB", fontSize: 11.5, color: "#9CA3AF", lineHeight: 1.5 }}>
            Momentum shows the relative evidence for each future. It is not a probability, and all four futures stay plausible. Every claim above cites the event or source behind it.
          </div>
        </div>
      </div>
    </div>
  );
}


// Tied targets (several futures share the highest rating): pills to choose which one the page is
// showing. Renders nothing with a single target.
export function TargetSwitcher({
  targetIds,
  focusId,
  scenarios,
  onFocus,
}: {
  targetIds: string[];
  focusId: string | null;
  scenarios: ScenarioLite[];
  onFocus: (id: string) => void;
}) {
  if (targetIds.length < 2) return null;
  return (
    <div role="tablist" aria-label="Target futures" className="flex flex-wrap gap-1.5">
      {targetIds.map((id) => {
        const s = scenarios.find((x) => x.id === id);
        if (!s) return null;
        const on = id === focusId;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={on}
            onClick={() => onFocus(id)}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium"
            style={{ border: `1px solid ${on ? (s.color ?? "#1E1B2E") : "#E5E7EB"}`, background: on ? "#fff" : "#FAFAFA", color: on ? "#1E1B2E" : "#6B7280" }}
          >
            <span className="h-[7px] w-[7px] rounded-full" style={{ background: s.color ?? "#9CA3AF" }} />
            {s.name}
          </button>
        );
      })}
    </div>
  );
}
