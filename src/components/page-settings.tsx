"use client";

// Settings — tabbed (Project / Team / AI Analyst / Integrations / Billing).
// Faithful Tailwind/shadcn port of page-monitoring-settings.jsx.
// Project + AI Analyst tabs are real, server-backed (GET/PATCH /projects/:id/settings and
// /ai-settings) — previously both were 100% cosmetic (uncontrolled defaultValue inputs, local
// useState toggles, no save path or behavioral effect at all).
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { INTERVIEW, type InterviewBlock } from "@/lib/onboarding/interview";
import type { OnboardingAnswers as OnboardingAnswersData } from "@/lib/actions/projects";
import { avatarFgFor } from "@/lib/user-display";
import type { TeamMember } from "@/lib/actions/team";
import type { ProjectSettings } from "@/lib/actions/project-settings";
import type { ProjectAiSettings } from "@/lib/actions/project-ai-settings";
import type { IntegrationCard } from "@/lib/actions/project-integrations";
import type { ProjectBilling } from "@/lib/actions/billing";
import type { ProjectAiUsage } from "@/lib/actions/ai-usage";
import type { SharpenFocalQuestionResult, CritiqueFocalQuestionResult } from "@/lib/actions/ai-settings-tasks";
import type { SettingsChatResult } from "@/lib/actions/ai-settings-chat";

const TABS = ["Project", "Team", "AI Analyst", "Integrations", "Billing"];

// Same window-global toast convention page-monitoring.tsx already uses (GlobalToast in
// app-shell.tsx).
interface FmWindow extends Window {
  FM_toast?: (opts: { message: string; actionText?: string; action?: string; duration?: number }) => void;
}

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</div>
      {multiline ? (
        <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-[80px]" />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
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

// Settings → Project's "Onboarding answers" (design/settings_onboarding_handoff) — a read-back
// of the four-block framing interview from onboarding (src/lib/onboarding/interview.ts), with
// per-block edit. Self-contained (own fetch/state) rather than threaded through PageSettings'
// own state, same as Field/Toggle above being pure presentational pieces — projectId/toast are
// its only inputs from the parent.
function OnboardingAnswers({ projectId, toast }: { projectId: string | null; toast: (message: string) => void }) {
  const [answers, setAnswers] = React.useState<OnboardingAnswersData | null>(null);
  const [loadError, setLoadError] = React.useState(false);
  const [openTag, setOpenTag] = React.useState<InterviewBlock["tag"] | null>("A");
  const [editingTag, setEditingTag] = React.useState<InterviewBlock["tag"] | null>(null);
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async (id: string) => {
    setLoadError(false);
    try {
      const res = await fetch(`/api/projects/${id}/onboarding-answers`);
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      // null when the project has no onboarding_answers row yet — getAnswer below already
      // treats that the same as every field being unanswered, nothing to normalize here.
      setAnswers(await res.json());
    } catch (err) {
      console.error("[settings] failed to load onboarding answers", err);
      setLoadError(true);
    }
  }, []);

  React.useEffect(() => {
    if (!projectId) return;
    load(projectId);
  }, [projectId, load]);

  if (!projectId) return null;

  const getAnswer = (id: string): string => (answers ? ((answers as unknown as Record<string, string | null>)[id] ?? "") : "");
  const answered = INTERVIEW.reduce((n, b) => n + b.qs.filter((q) => getAnswer(q.id).trim()).length, 0);
  const total = INTERVIEW.reduce((n, b) => n + b.qs.length, 0);

  const startEdit = (b: InterviewBlock) => {
    setDraft(Object.fromEntries(b.qs.map((q) => [q.id, getAnswer(q.id)])));
    setEditingTag(b.tag);
    setOpenTag(b.tag);
  };

  const save = async () => {
    setSaving(true);
    const prev = answers;
    try {
      const res = await fetch(`/api/projects/${projectId}/onboarding-answers`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
      setAnswers(data);
      setEditingTag(null);
    } catch (err) {
      console.error("[settings] failed to save onboarding answers", err);
      setAnswers(prev);
      toast(err instanceof Error ? err.message : "Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5 border-t border-[#F3F4F6] pt-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-brand-dark">Onboarding answers</div>
          <div className="mt-0.5 text-xs leading-[1.45] text-muted-foreground">
            What you told us when framing the project. The focal question, key forces and scenarios were drawn from these.
          </div>
        </div>
        <span className="font-mono text-[10.5px] tracking-[0.06em] text-text-3">
          {answered} OF {total} ANSWERED
        </span>
      </div>

      {loadError ? (
        <div className="rounded-[10px] border border-border bg-card p-3 text-[13px] text-muted-foreground">
          Couldn&apos;t load answers.{" "}
          <button onClick={() => load(projectId)} className="font-medium text-brand-orange700 underline">
            Retry.
          </button>
        </div>
      ) : (
        INTERVIEW.map((b) => {
          const isOpen = openTag === b.tag;
          const isEdit = editingTag === b.tag;
          const count = b.qs.filter((q) => getAnswer(q.id).trim()).length;
          return (
            <div key={b.tag} className="overflow-hidden rounded-[10px] border border-border bg-card">
              <button
                onClick={() => setOpenTag(isOpen ? null : b.tag)}
                className={cn("flex w-full items-center gap-2.5 px-3.5 py-[11px] text-left", isOpen ? "bg-[#FAFAFA]" : "bg-card")}
              >
                <span className="inline-flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-[6px] bg-brand-orangeLight text-[11.5px] font-bold text-brand-orange700">
                  {b.tag}
                </span>
                <span className="flex-1 font-mono text-[10.5px] tracking-[0.06em] text-[#374151]">{b.eyebrow}</span>
                <span className={cn("text-[11.5px]", count ? "text-muted-foreground" : "text-[#B45309]")}>
                  {count ? `${count}/${b.qs.length}` : "Not answered"}
                </span>
                <Icons.ArrowRight size={11} className={cn("flex-shrink-0 text-text-3 transition-transform", isOpen && "rotate-90")} />
              </button>
              {isOpen && (
                <div className="flex flex-col gap-3 px-3.5 pb-3.5 pt-1">
                  {b.qs.map((q) => {
                    const a = getAnswer(q.id).trim();
                    return (
                      <div key={q.id} className="flex flex-col gap-1.5">
                        <div className="text-xs font-medium text-muted-foreground">
                          {q.q}
                          {q.opt && <span className="font-normal text-text-3"> (optional)</span>}
                        </div>
                        {isEdit ? (
                          <Textarea
                            rows={q.big ? 3 : 2}
                            value={draft[q.id] ?? ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [q.id]: e.target.value }))}
                            className={q.big ? "min-h-[72px]" : "min-h-[48px]"}
                          />
                        ) : (
                          <div className={cn("whitespace-pre-wrap text-[13.5px] leading-[1.55]", a ? "text-brand-dark" : "italic text-text-3")}>
                            {a || "No answer"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="flex gap-2">
                    {isEdit ? (
                      <>
                        <Button variant="primary" size="sm" disabled={saving} onClick={() => save()}>
                          {saving ? "Saving…" : "Save answers"}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={saving} onClick={() => setEditingTag(null)}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => startEdit(b)}>
                        Edit answers
                      </Button>
                    )}
                  </div>
                  {isEdit && (
                    <div className="text-[11.5px] text-text-3">
                      Editing these won&apos;t rewrite your focal question. Use the assistant below to re-sharpen it.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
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
  const [team, setTeam] = React.useState<TeamMember[]>([]);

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

  // ---- Project tab ----
  const [projectSettings, setProjectSettings] = React.useState<ProjectSettings | null>(null);
  const [draft, setDraft] = React.useState({ name: "", focal_question: "", horizon: "", industry: "" });
  const [savingProject, setSavingProject] = React.useState(false);

  const loadProjectSettings = React.useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/projects/${id}/settings`);
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      const data: ProjectSettings = await res.json();
      if (projectIdRef.current !== id) return;
      setProjectSettings(data);
      // The effective question — same refined-overrides-raw fallback every AI prompt in the app
      // already uses (see project-settings.ts) — not the raw column alone, or an accepted
      // "Use this"/draft suggestion (which writes refined_focal_question) would never visibly
      // show up here.
      setDraft({ name: data.name, focal_question: data.refined_focal_question ?? data.focal_question, horizon: data.horizon, industry: data.industry });
    } catch (err) {
      console.error("[settings] failed to load project settings", err);
    }
  }, []);

  React.useEffect(() => {
    if (!projectId) return;
    loadProjectSettings(projectId);
  }, [projectId, loadProjectSettings]);

  // Resync when the Settings Ask AI accepts a drafted/sharpened focal question elsewhere in
  // the panel — same lightweight cross-component sync store.tsx's usePersistentState already
  // uses (fm:persist), so this tab and the Ask AI drawer never need to be prop-wired together.
  React.useEffect(() => {
    if (!projectId) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId === projectId) loadProjectSettings(projectId);
    };
    window.addEventListener("fm:project-settings-updated", onUpdated);
    return () => window.removeEventListener("fm:project-settings-updated", onUpdated);
  }, [projectId, loadProjectSettings]);

  // Same effective-value baseline loadProjectSettings seeds draft from — comparing against the
  // raw focal_question column here would misfire the moment a refined value is loaded (the
  // dirty flag would incorrectly flip true even though nothing's actually been typed).
  const effectiveFocalQuestion = projectSettings ? (projectSettings.refined_focal_question ?? projectSettings.focal_question) : "";

  const projectDirty =
    !!projectSettings &&
    (draft.name !== projectSettings.name ||
      draft.focal_question !== effectiveFocalQuestion ||
      draft.horizon !== projectSettings.horizon ||
      draft.industry !== projectSettings.industry);

  const saveProjectSettings = async () => {
    if (!projectId) return;
    setSavingProject(true);
    try {
      // If the user actually edited the focal question (vs. just Name/Horizon/Industry), clear
      // any stale refined_focal_question at the same time — otherwise every AI prompt elsewhere
      // in the app (Home, Strategy, Monitoring, ...) would keep silently preferring the old
      // refined text over this fresh edit forever, since they all read
      // `refined_focal_question ?? focal_question`.
      const focalQuestionChanged = draft.focal_question !== effectiveFocalQuestion;
      const body = focalQuestionChanged ? { ...draft, refined_focal_question: null } : draft;

      // Bounded timeout (same guard as sources.ts's processWebSource) — without this, a
      // stalled connection never rejects, the fetch never settles, and this button would stay
      // disabled forever with no recovery path.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      let res: Response;
      try {
        res = await fetch(`/api/projects/${projectId}/settings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
      setProjectSettings(data);
      toast("Project settings saved.");
    } catch (err) {
      console.error("[settings] failed to save project settings", err);
      const timedOut = err instanceof Error && err.name === "AbortError";
      toast(timedOut ? "Save timed out — check your connection and try again." : err instanceof Error ? err.message : "Couldn't save — try again.");
    } finally {
      setSavingProject(false);
    }
  };

  // ---- Project tab: inline "Ask AI about this project" ----
  // Mirrors ask-ai.tsx's context="settings" branch (same backend endpoints, same
  // fixed-task-menu + freeform-chat shape) but rendered inline in the Project tab card per the
  // design, rather than only reachable via the floating ⌘I drawer. Kept as its own local state
  // block rather than sharing ask-ai.tsx's — every context in that file already keeps its own
  // local result/chat state rather than one shared blob, so this follows the same convention.
  // "Refresh industry research" used to be a third chip here — removed (Ask AI audit,
  // design/2026-10-05 follow-up): it just re-ran Knowledge Base's own news-pull/local-actor-
  // scan under a different label. That capability lives on Knowledge Base's own Ask AI menu.
  type SettingsAskAiTask = "sharpen_focal_question" | "critique_focal_question";

  interface SettingsAskAiResultEntry {
    task: SettingsAskAiTask;
    ts: number;
    ok: boolean;
    error?: string;
    sharpen?: SharpenFocalQuestionResult;
    critique?: CritiqueFocalQuestionResult;
    applied?: boolean;
    appliedIndex?: number;
  }

  const ASK_AI_CHIPS: { id: SettingsAskAiTask; label: string }[] = [
    { id: "sharpen_focal_question", label: "Sharpen my focal question" },
    { id: "critique_focal_question", label: "Is this too broad or narrow?" },
  ];

  const [askAiResults, setAskAiResults] = React.useState<SettingsAskAiResultEntry[]>([]);
  const [runningAskAiTask, setRunningAskAiTask] = React.useState<SettingsAskAiTask | null>(null);

  const runAskAiTask = async (task: SettingsAskAiTask) => {
    if (!projectId) return;
    setRunningAskAiTask(task);
    try {
      const res = await fetch(`/api/projects/${projectId}/settings/ask-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      const data = await res.json();
      const entry: SettingsAskAiResultEntry = { task, ts: Date.now(), ok: true };
      if (task === "sharpen_focal_question") entry.sharpen = data as SharpenFocalQuestionResult;
      else entry.critique = data as CritiqueFocalQuestionResult;
      setAskAiResults((r) => [entry, ...r]);
    } catch (err) {
      console.error("[settings] ask-ai task failed", err);
      setAskAiResults((r) => [{ task, ts: Date.now(), ok: false, error: "Something went wrong running that task." }, ...r]);
    } finally {
      setRunningAskAiTask(null);
    }
  };

  // Fires the actual write (PATCH /settings) behind sharpen's "Use this" button, then refetches
  // this tab's own draft AND tells the floating drawer (if open) to resync — same
  // fm:project-settings-updated convention ask-ai.tsx's applySettingsSuggestion already uses.
  const applyAskAiSuggestion = async (index: number, patch: { refined_focal_question: string }, appliedIndex: number) => {
    if (!projectId) return;
    try {
      const res = await fetch(`/api/projects/${projectId}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      setAskAiResults((r) => r.map((entry, i) => (i === index ? { ...entry, applied: true, appliedIndex } : entry)));
      await loadProjectSettings(projectId);
      window.dispatchEvent(new CustomEvent("fm:project-settings-updated", { detail: { projectId } }));
    } catch (err) {
      console.error("[settings] failed to apply ask-ai suggestion", err);
      toast("Couldn't apply that suggestion — try again.");
    }
  };

  // Freeform "Ask anything…" — Send stays closed-book (askSettingsChat's default), Research is
  // the one explicit, user-invoked exception permitted to use live web search (see
  // SCHWARTZ_METHODOLOGY_SKILL.md's research-mode section).
  interface SettingsChatMsg {
    role: "ai" | "user";
    text: string;
    researched?: boolean;
    webCitations?: { title: string; url: string }[];
  }

  const [chatMessages, setChatMessages] = React.useState<SettingsChatMsg[]>([]);
  const [chatInput, setChatInput] = React.useState("");
  const [chatThinking, setChatThinking] = React.useState<"send" | "research" | null>(null);

  const sendAskAiChat = async (research: boolean) => {
    const question = chatInput.trim();
    if (!question || !projectId) return;
    setChatMessages((m) => [...m, { role: "user", text: question }]);
    setChatInput("");
    setChatThinking(research ? "research" : "send");
    try {
      const res = await fetch(`/api/projects/${projectId}/settings/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, research }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      const data: SettingsChatResult = await res.json();
      setChatMessages((m) => [...m, { role: "ai", text: data.answer, researched: data.researched, webCitations: data.webCitations }]);
    } catch (err) {
      console.error("[settings] ask-ai chat failed", err);
      setChatMessages((m) => [...m, { role: "ai", text: "Something went wrong answering that — try again." }]);
    } finally {
      setChatThinking(null);
    }
  };

  // ---- Team tab ----
  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/team`);
        if (!res.ok) throw new Error(`Request failed (${res.status}).`);
        const data = await res.json();
        if (!cancelled) setTeam(data);
      } catch (err) {
        console.error("[settings] failed to load team", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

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
              <Field label="Project name" value={draft.name} onChange={(v) => setDraft((d) => ({ ...d, name: v }))} />
              <Field
                label="Focal question"
                value={draft.focal_question}
                onChange={(v) => setDraft((d) => ({ ...d, focal_question: v }))}
                multiline
              />
              <Field label="Time horizon" value={draft.horizon} onChange={(v) => setDraft((d) => ({ ...d, horizon: v }))} />
              <Field label="Industry" value={draft.industry} onChange={(v) => setDraft((d) => ({ ...d, industry: v }))} />
              <div className="flex justify-end border-t border-[#F3F4F6] pt-4">
                <Button variant="primary" size="sm" disabled={!projectDirty || savingProject} onClick={saveProjectSettings}>
                  {savingProject ? "Saving…" : "Save changes"}
                </Button>
              </div>

              <OnboardingAnswers projectId={projectId} toast={toast} />

              <div className="border-t border-[#F3F4F6] py-4">
                <div className="mb-3 flex items-center gap-1.5 text-[13.5px] font-semibold">
                  <Icons.Sparkle size={14} stroke="#F97316" />
                  Ask AI about this project
                </div>

                <div className="mb-3 flex flex-wrap gap-1.5">
                  {ASK_AI_CHIPS.map((chip) => (
                    <Button
                      key={chip.id}
                      variant="soft"
                      size="sm"
                      disabled={!!runningAskAiTask || !projectId}
                      onClick={() => runAskAiTask(chip.id)}
                    >
                      {runningAskAiTask === chip.id ? "Running…" : chip.label}
                    </Button>
                  ))}
                </div>

                {askAiResults.length > 0 && (
                  <div className="mb-3 flex flex-col gap-2">
                    {askAiResults.map((r, i) => {
                      const label = ASK_AI_CHIPS.find((c) => c.id === r.task)?.label ?? r.task;
                      return (
                        <div key={i} className="rounded-[10px] border border-border bg-bg p-3 text-brand-dark">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-semibold">{label}</span>
                            <span className="font-mono text-[10px] text-text-3">{new Date(r.ts).toLocaleTimeString()}</span>
                          </div>
                          {!r.ok && <div className="text-[12.5px] text-[#EF4444]">{r.error}</div>}

                          {r.ok && r.sharpen && (
                            <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[12.5px] leading-[1.5]">
                              {r.sharpen.alternatives.map((alt, j) => (
                                <li key={j} className="rounded-[8px] border border-border bg-white p-2.5">
                                  <div className="mb-1 font-medium">{alt.refinedQuestion}</div>
                                  <p className="m-0 mb-2 text-muted-foreground">{alt.rationale}</p>
                                  <Button
                                    variant={r.applied && r.appliedIndex === j ? "ghost" : "soft"}
                                    size="sm"
                                    className="w-full"
                                    disabled={r.applied}
                                    onClick={() => applyAskAiSuggestion(i, { refined_focal_question: alt.refinedQuestion }, j)}
                                  >
                                    {r.applied && r.appliedIndex === j ? "Applied ✓" : "Use this"}
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}

                          {r.ok && r.critique && (
                            <div className="text-[12.5px] leading-[1.5]">
                              <div className="mb-1 font-mono text-[10.5px] uppercase tracking-[0.04em] text-brand-orange">
                                {r.critique.verdict.replace("_", " ")}
                              </div>
                              <p className="m-0 text-muted-foreground">{r.critique.rationale}</p>
                            </div>
                          )}

                        </div>
                      );
                    })}
                  </div>
                )}

                {chatMessages.length > 0 && (
                  <div className="mb-2 flex max-h-[240px] flex-col gap-2 overflow-y-auto">
                    {chatMessages.map((m, i) => (
                      <div
                        key={i}
                        className={cn(
                          "max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 text-[12.5px] leading-[1.5]",
                          m.role === "ai" ? "self-start bg-bg text-brand-dark" : "self-end bg-brand-orange text-white"
                        )}
                      >
                        {m.text}
                        {m.researched && (
                          <div className="mt-2 rounded-[8px] border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-[11.5px] leading-[1.5] text-[#1D4ED8]">
                            <span className="font-semibold uppercase tracking-[0.04em]">🌐 Live research — verify independently</span>
                            {m.webCitations && m.webCitations.length > 0 && (
                              <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0">
                                {m.webCitations.map((c, j) => (
                                  <li key={j} className="truncate">
                                    — {c.title}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    {chatThinking && (
                      <div className="flex items-center gap-1.5 self-start rounded-xl bg-bg px-3 py-2">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-text-3" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-text-3" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-text-3" />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <Input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") sendAskAiChat(false);
                    }}
                    placeholder="Ask anything about this project…"
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Ask with live web research — answer will be badged as unverified external content"
                    disabled={!chatInput.trim() || !!chatThinking}
                    onClick={() => sendAskAiChat(true)}
                  >
                    <Icons.Search size={12} />
                  </Button>
                  <Button variant="primary" size="sm" disabled={!chatInput.trim() || !!chatThinking} onClick={() => sendAskAiChat(false)}>
                    Send
                  </Button>
                </div>
              </div>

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

          {tab === "Team" && (
            <div>
              {team.map((m) => (
                <div key={m.id} className="flex items-center gap-3 border-b border-[#F3F4F6] py-3">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
                    style={{ background: m.avatar_color, color: avatarFgFor(m.avatar_color) }}
                  >
                    {m.initials}
                  </span>
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5">
                      <div className="text-[13.5px] font-medium">{m.name || m.email}</div>
                      {m.isCurrentUser && (
                        <span className="inline-flex items-center rounded bg-brand-orangeLight px-[6px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-brand-orange700">
                          You
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11.5px] text-text-3">{m.role.toUpperCase()}</div>
                  </div>
                  <Button variant="ghost" size="sm">
                    Manage
                  </Button>
                </div>
              ))}
              <Button variant="soft" size="sm" className="mt-3.5">
                <Icons.Plus size={12} /> Invite member
              </Button>
            </div>
          )}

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
