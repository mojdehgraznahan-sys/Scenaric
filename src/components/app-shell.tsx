"use client";

// App shell — sidenav + topbar + page content.
// Ported from the handoff app-shell.jsx; routing now comes from the App Router.
import { SampleBanner } from "@/components/sample-banner";
import * as React from "react";
import { usePathname } from "next/navigation";
import { SideNav } from "@/components/side-nav";
import { TopBar } from "@/components/top-bar";
import { GlobalToast } from "@/components/global-toast";
import { AiCreditsBanner } from "@/components/ai-credits-banner";
import { AskAI } from "@/components/ask-ai";
import { useNavigate } from "@/lib/use-navigate";
import { useScenarioShortcuts } from "@/components/storyline/scenario-context-header";
import { useStore } from "@/lib/store";
import { exitViewAs } from "@/lib/view-as";
import { isGatedPage } from "@/lib/step-access";
import { StepNotReady } from "@/components/step-not-ready";

export function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const pathname = usePathname();
  const store = useStore();
  const [exiting, setExiting] = React.useState(false);
  // (app) route group is not in the URL, so the page id is the first path segment.
  const page = pathname.split("/").filter(Boolean)[0] || "projects";

  // Cmd/Ctrl + 1/2 → jump between Matrix / Storyline.
  useScenarioShortcuts(navigate);

  // Later steps stay locked until what they need is there (beta feedback 2027-01-01; rules in
  // step-access.ts). Re-checked on every page change; a locked step page, however it was reached
  // (a link, a shortcut, the address bar), shows what has to happen first instead.
  const { refreshStepAccess, activeProjectId } = store;
  React.useEffect(() => {
    if (activeProjectId) void refreshStepAccess(activeProjectId);
  }, [page, activeProjectId, refreshStepAccess]);
  const lockedNeed = isGatedPage(page) && store.stepAccess && !store.stepAccess.open[page] ? store.stepAccess.need[page] : null;

  return (
    <div
      data-screen-label={"App · " + page}
      style={{ display: "flex", height: "100vh", overflow: "hidden", background: "#F5F5F5" }}
    >
      <SideNav navigate={navigate} page={page} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", marginLeft: 0 }}>
        {store.user.viewingOrg && (
          // Super admin view-as (0057): full access to someone else's workspace, so it must be
          // impossible to forget you're in it.
          <div className="flex items-center gap-3 bg-brand-dark px-4 py-2 text-ui text-white">
            <span className="h-2 w-2 rounded-full bg-brand-orange" />
            <span className="flex-1">
              Viewing <span className="font-semibold">{store.user.viewingOrg.name}</span> as super admin. Your changes are real and
              affect this customer&apos;s data.
            </span>
            <button
              onClick={() => navigate("/admin")}
              className="rounded-md border border-white/20 px-2.5 py-1 text-[12px] font-medium text-white/80 hover:bg-white/10"
            >
              All workspaces
            </button>
            <button
              disabled={exiting}
              onClick={async () => {
                setExiting(true);
                try {
                  await exitViewAs();
                } catch (err) {
                  console.error("[view-as] exit failed", err);
                  setExiting(false);
                }
              }}
              className="rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-brand-dark hover:bg-white/90 disabled:opacity-40"
            >
              {exiting ? "Exiting…" : "Exit"}
            </button>
          </div>
        )}
        {store.isSampleProject && page !== "projects" && <SampleBanner />}
        {store.user.orgRole === "viewer" && !store.isSampleProject && (
          <div className="border-b border-border bg-subtle px-4 py-1.5 text-[12px] text-muted-foreground">
            You have view-only access to this workspace. Ask an owner if you need to make changes.
          </div>
        )}
        <AiCreditsBanner />
        <TopBar page={page} />
        {/* Keyed on the active project: switching projects remounts the page, so no page can keep
            showing the previous project's data in its own state while the new project loads
            (Signals showed another project's forces right after onboarding, 2026-12-26). */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex" }}>
          <React.Fragment key={store.activeProjectId ?? "no-project"}>
            {lockedNeed && isGatedPage(page) ? (
              <div className="scroll-y flex-1 overflow-y-auto p-5">
                <StepNotReady page={page} need={lockedNeed} />
              </div>
            ) : (
              children
            )}
          </React.Fragment>
        </div>
      </div>
      <AskAI
        // Same reason: chat history, selections and results belong to one project.
        key={store.activeProjectId ?? "no-project"}
        // No AI on the read-only sample: Ask AI explains how to get a copy instead.
        sample={store.isSampleProject && page !== "projects"}
        context={
          store.isSampleProject
            ? undefined
            : page === "matrix"
            ? "matrix"
            : page === "knowledge"
              ? "knowledge"
              : page === "signals"
              ? "signals"
              : page === "strategy"
                ? "strategy"
                : page === "monitoring"
                  ? "monitoring"
                  : page === "home" || page === "futures" || page === "storyline"
                    ? // Futures and Storyline use the project-wide analyst (Home's grounded chat).
                      "home"
                    : page === "settings" || page === "setup"
                      ? "settings"
                      : undefined
        }
      />
      <GlobalToast navigate={navigate} />
    </div>
  );
}
