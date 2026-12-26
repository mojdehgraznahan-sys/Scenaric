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
import type { ProjectAiUsage } from "@/lib/actions/ai-usage";

const TABS = ["Project", "Team", "AI Analyst", "Integrations", "Billing"];

// Same window-global toast convention page-monitoring.tsx already uses (GlobalToast in
// app-shell.tsx).
interface FmWindow extends Window {
  FM_toast?: (opts: { message: string; actionText?: string; action?: string; duration?: number }) => void;
}

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <button
      onClick={() => onChange(!on)}
      disabled={disabled}
      className={cn(
        "relative h-5 w-9 rounded-full border-0 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        on ? "bg-brand-orange" : "bg-border"
      )}
    >
      <span
        className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-[left] duration-150"
        style={{ left: on ? 18 : 2 }}
      />
    </button>
  );
}

const AI_TOGGLES: { key: keyof Omit<ProjectAiSettings, "project_id">; label: string }[] = [
  { key: "auto_extract_insights", label: "Auto-extract insights from new sources" },
  { key: "daily_indicator_monitoring", label: "Daily monitoring scan (re-reads your tracked indicators each morning)" },
  { key: "daily_decision_scan", label: "Daily decision scan (refreshes Monitoring's inbox and Home's decisions)" },
  { key: "suggest_from_news_feeds", label: "Suggest signals from external news feeds" },
  { key: "weekly_digest", label: "Send weekly scenario digest" },
  { key: "strict_schwartz_mode", label: "Use Schwartz framework strictly (vs. exploratory)" },
];

// name → the connect route's :name param + a placeholder for the inline input.
const CONNECTABLE: Record<string, { routeName: string; placeholder: string }> = {
  Slack: { routeName: "slack", placeholder: "https://hooks.slack.com/services/…" },
  "RSS Feeds": { routeName: "rss", placeholder: "https://example.com/feed.xml" },
};

export function PageSettings() {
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

  const toast = React.useCallback((message: string) => {
    const w = window as FmWindow;
    if (w.FM_toast) w.FM_toast({ message });
  }, []);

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

  const toggleAiSetting = async (key: keyof Omit<ProjectAiSettings, "project_id">, next: boolean) => {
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
      toast("Couldn't save that setting — try again.");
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
      toast(timedOut ? "Connect timed out — check your connection and try again." : err instanceof Error ? err.message : "Couldn't connect — try again.");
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
      toast("Couldn't disconnect — try again.");
    }
  };

  // ---- Billing tab ----
  const [billing, setBilling] = React.useState<ProjectBilling | null>(null);
  const [aiUsage, setAiUsage] = React.useState<ProjectAiUsage | null>(null);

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

  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/ai-usage`);
        if (!res.ok) throw new Error(`Request failed (${res.status}).`);
        const data = await res.json();
        if (!cancelled) setAiUsage(data);
      } catch (err) {
        console.error("[settings] failed to load AI usage", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="grid grid-cols-[200px_1fr] gap-4">
        <div className="self-start rounded-xl border border-border bg-card p-2 shadow-card">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "mb-0.5 w-full rounded-[7px] border-0 px-3 py-[9px] text-left text-[13px] font-medium",
                tab === t ? "bg-brand-orangeLight text-brand-orange700" : "bg-transparent text-[#374151]"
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

              <div className="flex justify-between border-t border-[#F3F4F6] py-4">
                <div>
                  <div className="text-[13px] font-medium text-[#EF4444]">Reset prototype</div>
                  <div className="text-xs text-muted-foreground">Clear all localStorage and return to landing.</div>
                </div>
                <button onClick={store.reset} className="rounded-md border border-[#FECACA] bg-transparent px-[11px] py-[7px] text-[13px] font-medium text-[#EF4444]">
                  Reset
                </button>
              </div>
            </div>
          )}

          {tab === "Team" && <SettingsTeamTab projectId={projectId} orgRole={store.user.orgRole} toast={toast} />}

          {tab === "AI Analyst" && (
            <div className="flex flex-col gap-4">
              <div className="text-[13px] leading-[1.55] text-muted-foreground">
                Configure how the AI Analyst reads your knowledge base and proposes signals.
              </div>
              {AI_TOGGLES.map((t) => (
                <div key={t.key} className="flex items-center justify-between border-b border-[#F3F4F6] py-2">
                  <div className="text-[13.5px]">{t.label}</div>
                  <Toggle
                    on={aiSettings ? aiSettings[t.key] : false}
                    disabled={!aiSettings}
                    onChange={(next) => toggleAiSetting(t.key, next)}
                  />
                </div>
              ))}
            </div>
          )}

          {tab === "Integrations" && (
            <div className="grid grid-cols-2 gap-3">
              {integrations.map((intg) => {
                const connectable = !!CONNECTABLE[intg.name];
                const isConnecting = connectingName === intg.name;
                return (
                  <div key={intg.name} className="rounded-[10px] border border-border bg-white p-3.5">
                    <div className="mb-1 flex items-center justify-between">
                      <div className="text-sm font-semibold">{intg.name}</div>
                      <span
                        className={cn(
                          "inline-flex items-center rounded px-[7px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]",
                          intg.connected ? "bg-[#ECFDF5] text-[#065F46]" : "bg-[#FFFBEB] text-[#B45309]"
                        )}
                      >
                        {intg.connected ? "Connected" : connectable ? "Available" : "Coming soon"}
                      </span>
                    </div>
                    <div className="mb-3 text-[12.5px] leading-[1.5] text-muted-foreground">{intg.desc}</div>

                    {intg.connected && intg.detail && <div className="mb-2.5 truncate font-mono text-[11px] text-text-3">{intg.detail}</div>}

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
                <div className="mb-1 font-mono text-[11px] tracking-[0.06em] text-brand-orange700">CURRENT PLAN</div>
                <div className="text-2xl font-semibold capitalize tracking-[-0.015em]">{billing ? billing.plan : "…"}</div>
                <div className="mt-1 text-[13px] text-[#9A3412]">
                  {billing ? `${billing.seats} seat${billing.seats === 1 ? "" : "s"} in use` : ""}
                  {billing?.renewalDate ? ` · Renews ${billing.renewalDate}` : ""}
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => toast("Billing portal isn't connected yet — contact support to change your plan.")}
              >
                Manage subscription
              </Button>

              <div className="mt-6 rounded-[10px] border border-border bg-bg p-4">
                <div className="mb-1 font-mono text-[11px] uppercase tracking-[0.06em] text-text-3">AI USAGE — THIS PROJECT</div>
                {aiUsage ? (
                  <>
                    <div className="mt-2 grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-xl font-semibold tracking-[-0.015em]">{aiUsage.callCount.toLocaleString()}</div>
                        <div className="text-[12px] text-muted-foreground">AI calls logged</div>
                      </div>
                      <div>
                        <div className="text-xl font-semibold tracking-[-0.015em]">
                          {(aiUsage.inputTokens + aiUsage.outputTokens).toLocaleString()}
                        </div>
                        <div className="text-[12px] text-muted-foreground">tokens (in + out)</div>
                      </div>
                      <div>
                        <div className="text-xl font-semibold tracking-[-0.015em]">${aiUsage.estimatedCostUsd.toFixed(2)}</div>
                        <div className="text-[12px] text-muted-foreground">estimated spend</div>
                      </div>
                    </div>
                    <p className="m-0 mt-3 text-[12px] text-muted-foreground">
                      Estimated from logged token counts at Claude Sonnet 5&apos;s published rates — not an actual invoice.
                    </p>
                  </>
                ) : (
                  <div className="text-[13px] text-muted-foreground">Loading…</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
