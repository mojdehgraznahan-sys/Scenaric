// The executive briefing's content (CEO / CSO brief), built once from DecisionsData so the
// briefing window (DcBriefing, decision-ui.tsx) and the email that "Send" delivers
// (sendBriefing, actions/briefing.ts) always say the same thing. Pure: no React, no I/O.
import { LIKELIHOOD_LEVELS } from "@/lib/decision-model";
import { healthDisplay, momentumDisplay } from "@/lib/evidence";
import type { HistoryEntry } from "@/lib/decision-tracking";
import type { DecisionsData } from "@/lib/actions/decisions";

export type BriefAudience = "CEO" | "CSO";

export interface BriefScenario {
  id: string;
  name: string;
  color: string | null;
}

export interface BriefContent {
  targetName: string | null;
  headline: string;
  weakened: string | null;
  gainingAgainst: string | null;
  summary: string;
  decisions: { id: string; urgency: "urgent" | "high" | "medium"; title: string; body: string }[];
  movers: { eventId: string; title: string; cite: string | null; sourceTitle: string | null; observedAt: string; from: string; to: string }[];
  momentum: { id: string; name: string; color: string | null; label: string; isTarget: boolean }[];
  revision: { kind: string; text: string }[] | null;
  // Worth sending: there's a target, a decision waiting, or evidence that actually moved.
  hasContent: boolean;
}

/** Why there's nothing to send, shown under a disabled Send button. */
export const EMPTY_BRIEF_REASON = "Nothing to send yet: no target future, no decisions waiting and no evidence changes.";

const URGENCY_LABEL: Record<BriefContent["decisions"][number]["urgency"], string> = { urgent: "Urgent", high: "High", medium: "Medium" };

function latestScanChange(history: HistoryEntry[]): HistoryEntry | null {
  const scanRows = history.filter((h) => h.changedBy === "scan");
  if (scanRows.length === 0) return null;
  return [...scanRows].sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
}

const titleOf = (data: DecisionsData, eventId: string) => data.tracked.find((t) => t.eventId === eventId)?.title ?? "an untitled event";

export function buildBriefing(data: DecisionsData, scenarios: BriefScenario[], audience: BriefAudience): BriefContent {
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const target = data.targetScenarioId ? (byId.get(data.targetScenarioId) ?? null) : null;
  const health = data.targetScenarioId ? data.healthByScenario[data.targetScenarioId] : null;
  // Null when there isn't enough evidence to judge the route (see src/lib/evidence.ts).
  const healthLabel = data.targetScenarioId ? healthDisplay(health ?? undefined, data.evidenceByScenario[data.targetScenarioId]) : null;
  // Only name a leading future when evidence actually rose for it.
  const leading =
    [...scenarios]
      .filter((s) => (data.momentumByScenario[s.id]?.score ?? 0) > 0 && data.evidenceByScenario[s.id]?.kind === "ok")
      .sort((a, b) => (data.momentumByScenario[b.id]?.score ?? 0) - (data.momentumByScenario[a.id]?.score ?? 0))[0] ?? null;

  const decisions = data.actions
    .filter((a) => a.status === "pending" && (audience === "CSO" || a.audience === "ceo"))
    .map((a) => ({ id: a.id, urgency: a.urgency, title: a.title, body: a.body }));

  // Biggest mover first: |earliest-to-current level change| * impact.
  const movers = data.tracked
    .map((t) => ({ t, change: latestScanChange(t.history) }))
    .filter((x): x is { t: (typeof data.tracked)[number]; change: HistoryEntry } => x.change != null)
    .sort((a, b) => {
      const score = (x: typeof a) => Math.abs((x.t.currentLevel - (x.t.history[0]?.level ?? x.t.currentLevel)) * x.t.impact);
      return score(b) - score(a);
    })
    .slice(0, audience === "CEO" ? 3 : 6)
    .map(({ t, change }) => ({
      eventId: t.eventId,
      title: t.title,
      cite: change.cite,
      sourceTitle: change.sourceTitle,
      observedAt: change.observedAt,
      from: LIKELIHOOD_LEVELS[t.history[0]?.level ?? t.currentLevel],
      to: LIKELIHOOD_LEVELS[t.currentLevel],
    }));

  // A tie in the ratings gives several targets: one line each.
  const routeLine = (id: string): string | null => {
    const s = byId.get(id);
    if (!s) return null;
    const label = healthDisplay(data.healthByScenario[id], data.evidenceByScenario[id]);
    return label ? `Route to ${s.name} is ${label.toLowerCase()}.` : `Not enough information yet to judge the route to ${s.name}.`;
  };
  const targetIds = data.targetScenarioIds?.length ? data.targetScenarioIds : data.targetScenarioId ? [data.targetScenarioId] : [];
  const headline = !target
    ? "No target future yet: rate your futures to set one."
    : targetIds.length > 1
      ? targetIds.map(routeLine).filter(Boolean).join(" ")
      : healthLabel
        ? `Route to ${target.name} is ${healthLabel.toLowerCase()}.`
        : `Not enough information yet to judge the route to ${target.name}.`;

  const summary =
    (leading ? `Evidence is building fastest toward ${leading.name}. ` : "There isn't enough evidence yet to say which future is building. ") +
    `${decisions.length} decision${decisions.length === 1 ? "" : "s"} below.`;

  const revision =
    audience === "CSO" && data.revision && data.revision.status === "proposed" ? (data.revision.items as { kind: string; text: string }[]) : null;

  return {
    targetName: target?.name ?? null,
    headline,
    weakened: health?.weakening[0] ? titleOf(data, health.weakening[0].eventId) : null,
    gainingAgainst: health?.blockersRising[0] ? titleOf(data, health.blockersRising[0].eventId) : null,
    summary,
    decisions,
    movers,
    momentum: scenarios.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      label: momentumDisplay(data.momentumByScenario[s.id], data.evidenceByScenario[s.id]).label,
      isTarget: (data.targetScenarioIds ?? [data.targetScenarioId]).includes(s.id),
    })),
    revision,
    hasContent: !!target || decisions.length > 0 || movers.length > 0,
  };
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** The brief as an email body. Everything user- or AI-written is escaped. */
export function renderBriefingHtml(projectName: string, b: BriefContent, audience: BriefAudience, appUrl: string | null): string {
  const h = (t: string) => `<h3 style="margin:22px 0 8px;font:600 12px monospace;color:#6B7280;text-transform:uppercase">${esc(t)}</h3>`;
  const decisions = b.decisions.length
    ? b.decisions.map((d) => `<p style="margin:0 0 8px"><strong>[${URGENCY_LABEL[d.urgency]}] ${esc(d.title)}.</strong> ${esc(d.body)}</p>`).join("")
    : `<p style="color:#6B7280">Nothing pending.</p>`;
  const movers = b.movers.length
    ? b.movers
        .map(
          (m) =>
            `<p style="margin:0 0 8px"><strong>${esc(m.title)}</strong> · ${esc(m.from)} → ${esc(m.to)}<br><span style="color:#6B7280">${esc(m.cite ?? "")}${
              m.sourceTitle ? ` (${esc(m.sourceTitle)}, ${esc(new Date(m.observedAt).toLocaleDateString("en-GB"))})` : ""
            }</span></p>`
        )
        .join("")
    : `<p style="color:#6B7280">No evidence changes yet.</p>`;
  const momentum = b.momentum.map((s) => `<li>${esc(s.name)}: ${esc(s.label)}${s.isTarget ? " · target" : ""}</li>`).join("");
  const revision = b.revision?.length ? h("Pending revision to strategy") + b.revision.map((r) => `<p style="margin:0 0 6px"><strong>${esc(r.kind)}:</strong> ${esc(r.text)}</p>`).join("") : "";
  return `
    <div style="font-family:system-ui,sans-serif;color:#1E1B2E;max-width:640px">
      <p style="font:12px monospace;color:#9CA3AF;margin:0">${esc(projectName)} · ${audience} brief</p>
      <h2 style="margin:6px 0 8px;font-size:20px">${esc(b.headline)}</h2>
      ${b.weakened ? `<p style="margin:0"><strong>Weakened:</strong> ${esc(b.weakened)}</p>` : ""}
      ${b.gainingAgainst ? `<p style="margin:0"><strong>Gaining against you:</strong> ${esc(b.gainingAgainst)}</p>` : ""}
      <p style="color:#4B5563">${esc(b.summary)}</p>
      ${h("Decisions needed")}${decisions}
      ${h("What moved")}${movers}
      ${h("Scenario momentum")}<ul style="padding-left:18px;margin:0">${momentum}</ul>
      ${revision}
      <p style="margin-top:22px;font-size:12px;color:#9CA3AF">Momentum shows the relative evidence for each future. It is not a probability, and all four futures stay plausible.${
        appUrl ? ` <a href="${esc(appUrl)}/monitoring">Open Monitoring</a>` : ""
      }</p>
    </div>`;
}
