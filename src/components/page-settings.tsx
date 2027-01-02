"use client";

// Settings — tabbed (Project / Team / AI Analyst / Integrations / Billing).
// Faithful Tailwind/shadcn port of page-monitoring-settings.jsx.
// Project tab: onboarding v3's Settings › Project (settings-project-tab.tsx) — basics, answers,
// story and industry research, all autosaved. AI Analyst tab: real, server-backed /ai-settings.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { SettingsTeamTab } from "@/components/settings-team-tab";
import { SettingsProjectTab } from "@/components/settings-project-tab";
import type { ProjectAiSettings } from "@/lib/actions/project-ai-settings";
import type { IntegrationCard } from "@/lib/actions/project-integrations";
import type { ProjectBilling } from "@/lib/actions/billing";
import { getWorkspaceAiUsage } from "@/lib/actions/ai-usage";
import type { UsageTotals, WorkspaceAiUsage } from "@/lib/ai/workspace-usage";
import { AI_MODEL_LABEL } from "@/lib/ai/usage-cost";
import { ScheduledJobsPanel } from "@/components/settings-scheduled-jobs";
import { getScheduledJobsOverview, updateScheduledJobsLimit, type ScheduledJobsOverview } from "@/lib/actions/scheduled-jobs-settings";
import { toast as showToast } from "@/lib/toast";
import { PageHeader } from "@/components/ui/page-header";
import { stepHeading } from "@/lib/step-tracker";

const TABS = ["Project", "Team", "AI Analyst", "Integrations", "Billing"];

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <button
      onClick={() => onChange(!on)}
      disabled={disabled}
      className={cn(
        "relative h-5 w-9 rounded-full border-0 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40",
        on ? "bg-brand-orange" : "bg-border"
      )}
    >
      <span
        className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-card transition-[left] duration-150"
        style={{ left: on ? 18 : 2 }}
      />
    </button>
  );
}

// The scheduled jobs (news feed, scans, digest) have their own frequency panel below the
// toggles (settings-scheduled-jobs.tsx); these two are plain on/off settings.
const AI_TOGGLES: { key: "auto_extract_insights" | "strict_schwartz_mode"; label: string }[] = [
  { key: "auto_extract_insights", label: "Auto-extract insights from new sources" },
  { key: "strict_schwartz_mode", label: "Use Schwartz framework strictly (vs. exploratory)" },
];

// name → the connect route's :name param + a placeholder for the inline input.
const CONNECTABLE: Record<string, { routeName: string; placeholder: string }> = {
  Slack: { routeName: "slack", placeholder: "https://hooks.slack.com/services/…" },
  "RSS Feeds": { routeName: "rss", placeholder: "https://example.com/feed.xml" },
};

/** `setup`: the /setup page (step 1) — only the Project content, under a step heading. */
export function PageSettings({ setup = false }: { setup?: boolean } = {}) {
  const store = useStore();
  const [tab, setTab] = React.useState("Project");
  const projectId = store.activeProjectId;

  // Guards loadProjectSettings/loadIntegrations below against a project switch mid-fetch —
  // without checking this right before committing state, a slow fetch for the project just
  // switched AWAY from can resolve after the new project's own fetch and silently overwrite its
  // settings/integrations with the stale project's data.
  const projectIdRef = React.useRef(projectId);
  React.useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  const toast = React.useCallback((message: string) => showToast(message), []);

  // ---- AI Analyst tab ----
  const [aiSettings, setAiSettings] = React.useState<ProjectAiSettings | null>(null);

  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/ai-settings`);
        if (!res.ok) throw new Error(`Request failed (${res.status}).`);
        const data = await res.json();
        if (!cancelled) setAiSettings(data);
      } catch (err) {
        console.error("[settings] failed to load AI settings", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const toggleAiSetting = async <K extends keyof Omit<ProjectAiSettings, "project_id">>(key: K, next: ProjectAiSettings[K]) => {
    if (!projectId || !aiSettings) return;
    const previous = aiSettings;
    setAiSettings({ ...aiSettings, [key]: next }); // optimistic
    try {
      const res = await fetch(`/api/projects/${projectId}/ai-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
    } catch (err) {
      console.error("[settings] failed to save AI setting", err);
      setAiSettings(previous); // revert
      toast("Couldn't save that setting. Try again.");
    }
  };

  // ---- Integrations tab ----
  const [integrations, setIntegrations] = React.useState<IntegrationCard[]>([]);
  const [connectingName, setConnectingName] = React.useState<string | null>(null);
  const [connectInput, setConnectInput] = React.useState("");
  const [savingIntegration, setSavingIntegration] = React.useState(false);

  const loadIntegrations = React.useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/projects/${id}/integrations`);
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      const data = await res.json();
      if (projectIdRef.current !== id) return;
      setIntegrations(data);
    } catch (err) {
      console.error("[settings] failed to load integrations", err);
    }
  }, []);

  React.useEffect(() => {
    if (!projectId) return;
    loadIntegrations(projectId);
  }, [projectId, loadIntegrations]);

  const submitConnect = async (name: string) => {
    const routeName = CONNECTABLE[name]?.routeName;
    if (!projectId || !routeName || !connectInput.trim()) return;
    setSavingIntegration(true);
    try {
      // Same bounded-timeout guard as saveProjectSettings above (and sources.ts's
      // processWebSource) — a stalled connect request would otherwise never settle, leaving
      // this button disabled forever.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      let res: Response;
      try {
        res = await fetch(`/api/projects/${projectId}/integrations/${routeName}/connect`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: connectInput.trim() }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
      setConnectingName(null);
      setConnectInput("");
      await loadIntegrations(projectId);
      toast(`${name} connected.`);
    } catch (err) {
      console.error("[settings] failed to connect integration", err);
      const timedOut = err instanceof Error && err.name === "AbortError";
      toast(timedOut ? "Connecting timed out. Check your connection and try again." : err instanceof Error ? err.message : "Couldn't connect. Try again.");
    } finally {
      setSavingIntegration(false);
    }
  };

  const disconnectIntegration = async (name: string) => {
    const routeName = CONNECTABLE[name]?.routeName;
    if (!projectId || !routeName) return;
    try {
      const res = await fetch(`/api/projects/${projectId}/integrations/${routeName}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      await loadIntegrations(projectId);
      toast(`${name} disconnected.`);
    } catch (err) {
      console.error("[settings] failed to disconnect integration", err);
      toast("Couldn't disconnect. Try again.");
    }
  };

  // ---- Billing tab ----
  const [billing, setBilling] = React.useState<ProjectBilling | null>(null);
  const [aiUsage, setAiUsage] = React.useState<WorkspaceAiUsage | null>(null);
  const [aiUsageError, setAiUsageError] = React.useState(false);

  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/billing`);
        if (!res.ok) throw new Error(`Request failed (${res.status}).`);
        const data = await res.json();
        if (!cancelled) setBilling(data);
      } catch (err) {
        console.error("[settings] failed to load billing", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Workspace-wide, not per project: loaded when the Billing tab opens, fresh each time.
  React.useEffect(() => {
    if (tab !== "Billing") return;
    let cancelled = false;
    setAiUsageError(false);
    getWorkspaceAiUsage()
      .then((u) => {
        if (!cancelled) setAiUsage(u);
      })
      .catch((err) => {
        console.error("[settings] failed to load AI usage", err);
        if (!cancelled) setAiUsageError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  if (setup) {
    // Unfinished setup keeps the later steps locked (step-access.ts): say so, and how to finish.
    const access = store.stepAccess;
    const unfinished = access && !access.open.knowledge && !access.open.signals ? access.need.knowledge : null;
    return (
      <div className="scroll-y flex-1 overflow-y-auto p-5">
        <PageHeader
          className="mb-4"
          eyebrow={stepHeading("focal_question")}
          title="Set up your project"
          subtitle="Your project's basics, the story behind it, and the focal question every later step answers."
        />
        {unfinished && (
          <div className="mb-4 flex max-w-[920px] flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning-border bg-warning-bg px-3.5 py-2.5 text-body leading-[1.5] text-warning">
            <span>
              {unfinished.route.startsWith("/onboarding")
                ? "You haven't finished setting up this project, so the next steps are locked. Pick up where you left off."
                : "Write your focal question below to open the next steps."}
            </span>
            {unfinished.route.startsWith("/onboarding") && (
              <Button variant="primary" size="sm" onClick={() => window.location.assign(unfinished.route)}>
                Continue setup
              </Button>
            )}
          </div>
        )}
        <div className="max-w-[920px] rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex flex-col gap-[18px]">
            <SettingsProjectTab projectId={projectId} orgRole={store.user.orgRole} toast={toast} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <PageHeader className="mb-4" title="Settings" />
      <div className="grid grid-cols-[200px_1fr] gap-4">
        <div className="self-start rounded-xl border border-border bg-card p-2 shadow-card">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "mb-0.5 w-full rounded-[7px] border-0 px-3 py-[9px] text-left text-body font-medium",
                tab === t ? "bg-brand-orangeLight text-brand-orange700" : "bg-transparent text-text-1"
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-card">
          <h2 className="mb-3.5 text-lg font-semibold">{tab}</h2>

          {tab === "Project" && (
            <div className="flex flex-col gap-[18px]">
              <SettingsProjectTab projectId={projectId} orgRole={store.user.orgRole} toast={toast} />
            </div>
          )}

          {tab === "Team" && <SettingsTeamTab projectId={projectId} orgRole={store.user.orgRole} toast={toast} />}

          {tab === "AI Analyst" && (
            <div className="flex flex-col gap-4">
              <div className="text-body leading-[1.55] text-muted-foreground">
                Configure how the AI Analyst reads your knowledge base and proposes signals.
              </div>
              {AI_TOGGLES.map((t) => (
                <div key={t.key} className="flex items-center justify-between border-b border-hairline py-2">
                  <div className="text-body">{t.label}</div>
                  <Toggle
                    on={aiSettings ? aiSettings[t.key] : false}
                    disabled={!aiSettings}
                    onChange={(next) => toggleAiSetting(t.key, next)}
                  />
                </div>
              ))}
              {projectId && (
                <ScheduledJobsPanel
                  projectId={projectId}
                  settings={aiSettings}
                  readOnly={store.user.orgRole === "viewer"}
                  onFrequencyChange={(column, frequency) => toggleAiSetting(column, frequency)}
                  toast={toast}
                />
              )}
            </div>
          )}

          {tab === "Integrations" && (
            <div className="grid grid-cols-2 gap-3">
              {/* Only what can be connected today (CONNECTABLE) or already is; the rest stays hidden until it works. */}
              {integrations.filter((intg) => intg.connected || !!CONNECTABLE[intg.name]).map((intg) => {
                const connectable = !!CONNECTABLE[intg.name];
                const isConnecting = connectingName === intg.name;
                return (
                  <div key={intg.name} className="rounded-[10px] border border-border bg-white p-3.5">
                    <div className="mb-1 flex items-center justify-between">
                      <div className="text-sm font-semibold">{intg.name}</div>
                      <span
                        className={cn(
                          "inline-flex items-center rounded px-[7px] py-0.5 text-2xs font-semibold uppercase tracking-[0.04em]",
                          intg.connected ? "bg-success-bg text-success" : "bg-hairline text-text-2"
                        )}
                      >
                        {intg.connected ? "Connected" : "Not connected"}
                      </span>
                    </div>
                    <div className="mb-3 text-ui leading-[1.5] text-muted-foreground">{intg.desc}</div>

                    {intg.connected && intg.detail && <div className="mb-2.5 truncate font-mono text-meta text-text-3">{intg.detail}</div>}

                    {isConnecting ? (
                      <div className="flex flex-col gap-1.5">
                        <Input
                          value={connectInput}
                          onChange={(e) => setConnectInput(e.target.value)}
                          placeholder={CONNECTABLE[intg.name].placeholder}
                          autoFocus
                        />
                        <div className="flex gap-1.5">
                          <Button variant="primary" size="sm" disabled={!connectInput.trim() || savingIntegration} onClick={() => submitConnect(intg.name)}>
                            {savingIntegration ? "Connecting…" : "Save"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setConnectingName(null);
                              setConnectInput("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        variant={intg.connected ? "ghost" : "soft"}
                        size="sm"
                        disabled={!connectable}
                        title={connectable ? undefined : "Not yet available"}
                        onClick={() => (intg.connected ? disconnectIntegration(intg.name) : setConnectingName(intg.name))}
                      >
                        {intg.connected ? "Disconnect" : "Connect"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === "Billing" && (
            <div>
              <div className="mb-[18px] rounded-[10px] border border-brand-orange100 bg-brand-orangeLight p-4">
                <div className="mb-1 font-mono text-meta tracking-[0.06em] text-brand-orange700">CURRENT PLAN</div>
                <div className="text-2xl font-semibold capitalize tracking-[-0.015em]">{billing ? billing.plan : "…"}</div>
                <div className="mt-1 text-body text-[#9A3412]">
                  {billing ? `${billing.seats} seat${billing.seats === 1 ? "" : "s"} in use` : ""}
                  {billing?.renewalDate ? ` · Renews ${billing.renewalDate}` : ""}
                </div>
              </div>

              <div>
                <WorkspaceAiUsagePanel usage={aiUsage} failed={aiUsageError} />
              </div>
              <div className="mt-4">
                <ScheduledLimitCard active={tab === "Billing"} toast={toast} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Billing › AI usage (workspace) ----

const fmtTokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k` : n.toLocaleString();
const fmtUsd = (n: number) => (n > 0 && n < 0.01 ? "< $0.01" : `$${n.toFixed(2)}`);
const fmtMonth = (key: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });

function UsageStat({ label, totals }: { label: string; totals: UsageTotals }) {
  return (
    <div className="rounded-lg border border-border bg-white p-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 text-xl font-semibold tracking-[-0.015em]">{fmtTokens(totals.totalTokens)}</div>
      <div className="text-[12px] text-muted-foreground">
        tokens · {totals.callCount.toLocaleString()} AI call{totals.callCount === 1 ? "" : "s"}
      </div>
      <div className="mt-1 text-[12px] text-text-1">≈ {fmtUsd(totals.estimatedCostUsd)}</div>
    </div>
  );
}

function WorkspaceAiUsagePanel({ usage, failed }: { usage: WorkspaceAiUsage | null; failed: boolean }) {
  const maxMonth = Math.max(1, ...(usage?.months.map((m) => m.totals.totalTokens) ?? [0]));
  return (
    <div className="rounded-[10px] border border-border bg-bg p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-mono text-meta uppercase tracking-[0.06em] text-text-3">AI usage — this workspace</div>
        <span className="rounded-full bg-success-bg px-2 py-px text-meta font-medium text-success-strong">Free during the beta</span>
      </div>
      <p className="m-0 mt-1 text-ui leading-[1.5] text-muted-foreground">
        Every AI feature in every project of this workspace counts here. AI use isn&apos;t charged during the beta; this shows how much your
        workspace uses.
      </p>

      {failed ? (
        <div className="mt-3 text-body text-danger">Couldn&apos;t load AI usage. Try again in a moment.</div>
      ) : !usage ? (
        <div className="mt-3 text-body text-muted-foreground">Loading…</div>
      ) : usage.allTime.callCount === 0 ? (
        <div className="mt-3 text-body text-muted-foreground">No AI usage yet.</div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-3 max-[700px]:grid-cols-1">
            <UsageStat label={`This month · ${fmtMonth(usage.months[0].month, { month: "short" })}`} totals={usage.thisMonth} />
            <UsageStat label={`Last month · ${fmtMonth(usage.months[1].month, { month: "short" })}`} totals={usage.lastMonth} />
            <UsageStat label="All time" totals={usage.allTime} />
          </div>

          <div className="mt-4">
            <div className="mb-1.5 text-ui font-semibold">Last {usage.months.length} months</div>
            <div className="flex flex-col gap-1">
              {usage.months.map((m) => (
                <div key={m.month} className="grid grid-cols-[110px_minmax(0,1fr)_120px] items-center gap-2 text-[12px]">
                  <span className="text-muted-foreground">{fmtMonth(m.month, { month: "short", year: "numeric" })}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-hairline">
                    <div className="h-full rounded-full bg-brand-orange" style={{ width: `${(m.totals.totalTokens / maxMonth) * 100}%` }} />
                  </div>
                  <span className="text-right text-text-1">
                    {fmtTokens(m.totals.totalTokens)} · {fmtUsd(m.totals.estimatedCostUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 text-ui font-semibold">By project</div>
            <table className="w-full border-collapse text-ui">
              <thead>
                <tr className="eyebrow text-left">
                  <th className="py-1 font-medium">Project</th>
                  <th className="py-1 text-right font-medium">This month</th>
                  <th className="py-1 text-right font-medium">All time</th>
                  <th className="py-1 text-right font-medium">≈ Cost (all time)</th>
                </tr>
              </thead>
              <tbody>
                {usage.byProject.map((p) => (
                  <tr key={p.projectId ?? "none"} className="border-t border-border">
                    <td className="py-1.5">
                      {p.projectId ? p.name ?? "Untitled project" : <span className="text-muted-foreground">Project setup and deleted projects</span>}
                    </td>
                    <td className="py-1.5 text-right">{fmtTokens(p.thisMonth.totalTokens)}</td>
                    <td className="py-1.5 text-right">{fmtTokens(p.allTime.totalTokens)}</td>
                    <td className="py-1.5 text-right">{fmtUsd(p.allTime.estimatedCostUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="m-0 mt-3 text-meta leading-[1.5] text-muted-foreground">
            Costs are estimates from token counts at {AI_MODEL_LABEL}&apos;s published rates, not an invoice. Months are calendar months in UTC.
            Usage from before this view existed only counts where it was linked to a project.
          </p>
        </>
      )}
    </div>
  );
}

// ---- Billing › Scheduled AI jobs limit (workspace) ----

function ScheduledLimitCard({ active, toast }: { active: boolean; toast: (message: string) => void }) {
  const [overview, setOverview] = React.useState<ScheduledJobsOverview | null>(null);
  const [draft, setDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!active) return;
    let cancelled = false;
    getScheduledJobsOverview(null)
      .then((o) => {
        if (cancelled) return;
        setOverview(o);
        setDraft(o.limitUsd.toFixed(2));
      })
      .catch((err) => console.error("[settings] failed to load the scheduled jobs limit", err));
    return () => {
      cancelled = true;
    };
  }, [active]);

  const amount = Number(draft);
  const valid = draft.trim() !== "" && Number.isFinite(amount) && amount >= 0 && amount <= 1000;
  const changed = !!overview && valid && Math.round(amount * 100) / 100 !== overview.limitUsd;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed) return;
    setSaving(true);
    try {
      const limitUsd = await updateScheduledJobsLimit(amount);
      setOverview((o) => (o ? { ...o, limitUsd } : o));
      setDraft(limitUsd.toFixed(2));
      toast("Monthly limit saved.");
    } catch (err) {
      console.error("[settings] failed to save the limit", err);
      toast("Couldn't save the limit. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const spent = overview?.spentThisMonthUsd ?? 0;
  const pct = overview && overview.limitUsd > 0 ? Math.min(100, (spent / overview.limitUsd) * 100) : overview ? 100 : 0;

  return (
    <form onSubmit={save} className="rounded-[10px] border border-border bg-bg p-4">
      <div className="font-mono text-meta uppercase tracking-[0.06em] text-text-3">Scheduled AI jobs — monthly limit</div>
      <p className="m-0 mt-1 text-ui leading-[1.5] text-muted-foreground">
        The news feed, scans and digest you schedule in AI Analyst stop for the rest of the month once this workspace&apos;s scheduled runs
        reach this amount. Everything you do yourself keeps working.
      </p>
      {!overview ? (
        <div className="mt-3 text-body text-muted-foreground">Loading…</div>
      ) : (
        <>
          <div className="mt-3 flex items-baseline justify-between text-body">
            <span>
              <b>${spent.toFixed(2)}</b> used this month
            </span>
            <span className="text-muted-foreground">of ${overview.limitUsd.toFixed(2)}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-hairline">
            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-danger-strong" : "bg-brand-orange")} style={{ width: `${pct}%` }} />
          </div>
          {overview.isOwner ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="scheduled-limit" className="text-ui text-muted-foreground">
                Limit per month ($)
              </label>
              <Input
                id="scheduled-limit"
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="h-8 w-[110px]"
              />
              <Button type="submit" variant="primary" size="sm" disabled={!changed || saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
              {!valid && <span className="text-[12px] text-danger">Enter an amount between $0 and $1,000.</span>}
            </div>
          ) : (
            <div className="mt-3 text-[12px] text-muted-foreground">Only workspace owners can change the limit.</div>
          )}
        </>
      )}
    </form>
  );
}
