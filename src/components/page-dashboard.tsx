"use client";

// Home / Dashboard — faithful Tailwind/shadcn port of the handoff page-dashboard.jsx. Now the
// "Setup view" half of page-home.tsx's PageHome switch (design/2026-10-05/04-home-ceo-view/
// PROMPTS.md Prompt 1) — rendered standalone until a project has a strategy, after which CEO
// view (page-home-v2.tsx) becomes the default. Store-driven for project identity (name/
// horizon/industry/lastEdited); KPIs, the step tracker (same steps as the left nav), and the News Feed are
// all fetched from GET /projects/:id/dashboard and GET /projects/:id/news — real per-project
// data, not the seed.stats/seed.news demo data this page used to read.
//
// The News Feed's old "+ Add to Signals" button is gone (Prompt 1, bullet 4) — new events now
// come in only through Monitoring's decision-scan inbox, not an ad hoc per-article button here.
// The underlying POST .../news/:id/add-to-signals route is untouched (not deleted — same grace-
// period caution as 0042's indicators retirement), it's just no longer called from here.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import type { ProjectDashboard } from "@/lib/actions/dashboard";
import type { NewsItemRow } from "@/lib/actions/news";
import { STEPS, STEP_GROUP_LABELS, type StepGroup } from "@/lib/step-tracker";
import { PageHeader } from "@/components/ui/page-header";
import { isGatedPage } from "@/lib/step-access";

const EMPTY_KPI = { value: 0, sub: "" };

// `top`: Home's shared strip (focal question, next step, since you were last here), rendered at
// the top of this view's own scroll area.
export function PageDashboard({ top }: { top?: React.ReactNode }) {
  const store = useStore();
  const navigate = useNavigate();
  const project = store.project;
  const projectId = store.activeProjectId;
  const activeProject = (store.projects || []).find((p) => p.id === projectId);

  // Initialized from the store's own already-server-derived copy (list_projects_with_progress,
  // same RPC the dashboard endpoint below calls) so the tile tracker doesn't flash "Not started"
  // before the fetch resolves — then the fetch's own value (same source of truth) takes over.
  const [dashboard, setDashboard] = React.useState<ProjectDashboard | null>(null);

  const [news, setNews] = React.useState<NewsItemRow[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    (async () => {
      try {
        // The next step is in Home's shared strip now (getHomeSummary, no AI), so this view no
        // longer asks the AI for "recommended next" copy on every load.
        const [dashboardRes, newsRes] = await Promise.all([fetch(`/api/projects/${projectId}/dashboard`), fetch(`/api/projects/${projectId}/news?unread=true`)]);
        if (!cancelled && dashboardRes.ok) setDashboard(await dashboardRes.json());
        if (!cancelled && newsRes.ok) {
          const data = await newsRes.json();
          setNews(data.items);
          setUnreadCount(data.unreadCount);
        }
      } catch (err) {
        console.error("[dashboard] failed to load dashboard data", err);
      } finally {
        // Fired only after the unread fetch above resolves — stamping the view first would
        // erase this same visit's own "unread" badge before it's ever shown.
        // Not on the read-only sample, where nothing is written.
        if (!cancelled && !store.isSampleProject) fetch(`/api/projects/${projectId}/dashboard/view`, { method: "POST" }).catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId, store.isSampleProject]);

  // Same steps, names and order as the left nav. Until the dashboard loads, nothing is shown as
  // done (the project list only carries a count, not which steps it covers).
  // A step that isn't open yet (step-access.ts) is shown locked, with what it needs first.
  const lockedNeed = (route: string) => {
    const page = route.replace(/^\//, "");
    const access = store.stepAccess;
    return access && isGatedPage(page) && !access.open[page] ? access.need[page] : null;
  };
  const tiles = STEPS.map((s, i) => ({ ...s, number: i + 1, done: !!dashboard?.steps[s.id], locked: lockedNeed(s.route) }));
  const tileGroups = tiles.reduce<{ group: StepGroup; tiles: typeof tiles }[]>((acc, t) => {
    const last = acc[acc.length - 1];
    if (last && last.group === t.group) last.tiles.push(t);
    else acc.push({ group: t.group, tiles: [t] });
    return acc;
  }, []);
  const tilesDone = tiles.filter((t) => t.done).length;
  const pct = Math.round((tilesDone / tiles.length) * 100);

  const lastEditedLabel = (() => {
    if (!activeProject || !activeProject.lastEdited) return "just now";
    const diffH = Math.round((Date.now() - new Date(activeProject.lastEdited).getTime()) / 3600000);
    if (diffH < 1) return "just now";
    if (diffH < 24) return diffH + "h ago";
    return Math.round(diffH / 24) + "d ago";
  })();

  const kpis = [
    {
      label: "Signals",
      ...(dashboard?.kpis.signals ?? EMPTY_KPI),
      tone: "text-brand-orange",
      route: "/signals",
    },
    {
      // Inbox events count too (beta feedback 2026-12-27).
      label: "Events",
      ...(dashboard?.kpis.events ?? EMPTY_KPI),
      tone: "text-[#8B5CF6]",
      route: "/signals",
    },
    {
      label: "Futures",
      ...(dashboard?.kpis.scenarios ?? EMPTY_KPI),
      tone: "text-[#3B82F6]",
      route: "/futures",
    },
    {
      label: "Events tracked",
      ...(dashboard?.kpis.trackedEvents ?? EMPTY_KPI),
      tone: "text-danger",
      route: "/monitoring",
    },
    {
      label: "Strategic options",
      ...(dashboard?.kpis.strategicOptions ?? EMPTY_KPI),
      tone: "text-[#10B981]",
      route: "/strategy?tab=wind",
    },
  ];

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-[1080px]">
        <PageHeader
          className="mb-5"
          eyebrow={`Welcome back, ${((store.user && store.user.name) || "there").split(" ")[0]}`}
          title={project.name}
          subtitle={[project.horizon ? project.horizon + " horizon" : null, project.industry || null, "Last updated " + lastEditedLabel]
            .filter(Boolean)
            .join(" · ")}
        />

        {top}

        {/* Progress strip */}
        <div className="mb-4 rounded-xl border border-border bg-card p-5 shadow-card">
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Methodology progress</div>
              <div className="mt-0.5 text-ui text-muted-foreground">
                {tilesDone === 0 ? "Not started yet — let's begin" : `${tilesDone} of ${tiles.length} steps complete — keep going`}
              </div>
            </div>
            <div className="font-mono text-title font-semibold tracking-[-0.02em] text-brand-orange">
              {pct}
              <span className="text-text-3">%</span>
            </div>
          </div>
          <div className="mb-4 h-1 overflow-hidden rounded-full bg-border">
            <div className="h-full rounded-full bg-brand-orange" style={{ width: pct + "%" }} />
          </div>
          {/* Grouped like the left nav: Setup · Inputs · Matrix · Scenarios · Decisions */}
          <div className="flex flex-wrap gap-x-3 gap-y-2.5">
            {tileGroups.map(({ group, tiles: groupTiles }) => (
              <div key={group} className="flex min-w-0 flex-col gap-1" style={{ flex: `${groupTiles.length} 1 ${groupTiles.length * 96}px` }}>
                <div className="h-3 font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-text-3">{STEP_GROUP_LABELS[group] ?? ""}</div>
                <div className="flex gap-1.5">
                  {groupTiles.map((step) => (
                    <button
                      key={step.id}
                      onClick={() => !step.locked && navigate(step.route)}
                      aria-disabled={!!step.locked || undefined}
                      title={step.locked ? `First: ${step.locked.text}` : undefined}
                      aria-label={`Step ${step.number}: ${step.label}${step.done ? ", done" : ""}${step.locked ? `. Locked. First: ${step.locked.text}` : ""}`}
                      className={cn(
                        "flex flex-1 flex-col items-center gap-1 rounded-md border px-1.5 py-2 transition-[border,background] duration-[120ms]",
                        step.done
                          ? "border-brand-orange100 bg-brand-orangeLight"
                          : step.locked
                            ? "cursor-not-allowed border-dashed border-border bg-subtle opacity-70"
                            : "border-border bg-white hover:border-border-strong"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-2xs font-semibold",
                          step.done ? "bg-brand-orange text-white" : "bg-hairline text-text-3"
                        )}
                      >
                        {/* The number stays once a step is done (beta feedback 2027-01-01): a check
                            replacing it made "step 3" impossible to find on a finished tracker. */}
                        {step.number}
                      </span>
                      <span
                        className={cn(
                          "text-center text-2xs font-medium leading-[1.2]",
                          step.done ? "text-brand-orange700" : "text-muted-foreground"
                        )}
                      >
                        {step.done && <span aria-hidden>✓ </span>}
                        {step.locked && <Icons.Lock size={9} className="mr-0.5 inline-block align-[-1px]" />}
                        {step.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Four KPI cards */}
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {kpis.map((k) => (
            <button
              key={k.label}
              onClick={() => navigate(k.route)}
              className="rounded-xl border border-border bg-white p-4 text-left shadow-card"
            >
              <div className="font-mono text-meta uppercase tracking-[0.06em] text-text-3">{k.label}</div>
              <div className={cn("mt-1 text-[30px] font-semibold tracking-[-0.02em]", k.tone)}>{k.value}</div>
              <div className="mt-0.5 text-meta text-muted-foreground">{k.sub}</div>
            </button>
          ))}
        </div>

        {/* News feed */}
        <div className="rounded-xl border border-border bg-card shadow-card">
          <div className="flex items-center justify-between border-b border-border px-[18px] py-3.5">
            <div className="flex items-center gap-2">
              <Icons.Radio size={14} stroke="#1E1B2E" />
              <span className="text-sm font-semibold">News Feed</span>
              <span className="font-mono text-meta text-text-3">· {unreadCount} unread</span>
            </div>
            <div className="flex gap-1.5">
              <Button variant="ghost" size="sm" onClick={() => navigate("/knowledge")}>
                View all
              </Button>
            </div>
          </div>
          {news.length === 0 ? (
            <div className="px-[18px] py-6 text-center text-body text-muted-foreground">
              No news pulled yet. The news feed runs on the schedule set in Settings › AI Analyst, if it&apos;s turned on.
            </div>
          ) : (
            news.map((n, i) => (
              <div
                key={n.id}
                className={cn("flex items-center gap-3 px-[18px] py-3", i < news.length - 1 && "border-b border-hairline")}
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 text-body font-medium leading-[1.4] text-brand-dark">{n.title}</div>
                  <div className="font-mono text-meta text-text-3">
                    {n.source.toUpperCase()} · {timeAgoLabel(n.published_at)}
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex flex-shrink-0 items-center rounded px-[7px] py-0.5 text-2xs font-semibold uppercase tracking-[0.04em]",
                    n.impact === "HIGH" ? "bg-brand-orangeLight text-brand-orange700" : "bg-warning-bg text-warning-strong"
                  )}
                >
                  {n.impact}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function timeAgoLabel(iso: string | null): string {
  if (!iso) return "recently";
  const diffH = Math.round((Date.now() - new Date(iso).getTime()) / 3600000);
  if (diffH < 1) return "just now";
  if (diffH < 24) return diffH + "h ago";
  return Math.round(diffH / 24) + "d ago";
}
