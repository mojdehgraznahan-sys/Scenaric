"use client";

// Projects dashboard — the landing screen after login/signup. Lists every scenario-planning
// project the user owns; each opens directly into the active project, no separate
// "select project" step needed elsewhere. Faithful Tailwind/shadcn port of the handoff
// page-projects.jsx.
//
// NOTE ON SCOPE: this screen introduces the projects[] collection and activeProjectId in
// the store (see src/lib/store.tsx). It syncs the legacy single store.project object on
// open/create so the existing methodology pages (Home, Settings, Knowledge Base, Signals,
// Matrix, Canvas, Storyline, Narrative, Strategy, Monitoring) keep working unchanged.
// Fully scoping each of those pages' data (signals/scenarios/etc.) by project id is a
// separate follow-up, not done here — same as the source design.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { listUnfinishedSetups } from "@/lib/actions/onboarding-v3";
import type { ProjectSummary } from "@/lib/types";
import { TOTAL_STEPS } from "@/lib/step-tracker";
import { DUPLICATE_PROJECT_NAME_MESSAGE, isProjectNameTaken } from "@/lib/projects/name";


function fmtRelative(iso: string) {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const day = 24 * 60 * 60 * 1000;
  const days = Math.floor(diffMs / day);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return days + "d ago";
  if (days < 30) return Math.floor(days / 7) + "w ago";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function PageProjects() {
  const store = useStore();
  const navigate = useNavigate();
  const allProjects = store.projects || [];
  const [showArchived, setShowArchived] = React.useState(false);
  const [menuFor, setMenuFor] = React.useState<string | null>(null);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [renameError, setRenameError] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<string | null>(null);

  const active = allProjects.filter((p) => !p.archived);
  const archived = allProjects.filter((p) => p.archived);

  const userName = (store.user && store.user.name) || "there";
  const userFirst = userName.split(" ")[0];
  // The real company from sign-up (the workspace name), never a guess or a placeholder.
  const companyLabel = store.user?.company ?? null;

  // Onboarding v3 creates the project at "Start the story"; until the user finishes, opening it
  // resumes the setup instead of landing on an empty Home.
  const [unfinished, setUnfinished] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    listUnfinishedSetups()
      .then((ids) => setUnfinished(new Set(ids)))
      .catch((err) => console.error("[page-projects] couldn't check unfinished setups", err));
  }, [allProjects.length]);

  const openProject = (proj: ProjectSummary) => {
    if (unfinished.has(proj.id)) {
      navigate(`/onboarding?project=${proj.id}`);
      return;
    }
    store.setActiveProjectId(proj.id);
    navigate("/home");
  };

  const duplicateProject = (proj: ProjectSummary) => {
    setMenuFor(null);
    store.duplicateProject(proj.id).catch((err) => console.error("[page-projects] duplicate failed", err));
  };

  const archiveProject = (id: string) => {
    setMenuFor(null);
    store.archiveProject(id).catch((err) => console.error("[page-projects] archive failed", err));
  };
  const restoreProject = (id: string) => {
    store.restoreProject(id).catch((err) => console.error("[page-projects] restore failed", err));
  };
  const deleteProject = (id: string) => {
    setConfirmDelete(null);
    setMenuFor(null);
    store.deleteProject(id).catch((err) => console.error("[page-projects] delete failed", err));
  };

  const startRename = (proj: ProjectSummary) => {
    setRenaming(proj.id);
    setRenameValue(proj.name);
    setRenameError(null);
    setMenuFor(null);
  };
  const commitRename = () => {
    // Names are unique within the org (archived projects included): keep the field open with a
    // message rather than sending a rename the server will refuse.
    if (renaming && isProjectNameTaken(allProjects, renameValue, renaming)) {
      setRenameError(DUPLICATE_PROJECT_NAME_MESSAGE);
      return;
    }
    if (renaming && renameValue.trim()) {
      store.renameProject(renaming, renameValue.trim()).catch((err) => console.error("[page-projects] rename failed", err));
    }
    setRenaming(null);
    setRenameError(null);
  };

  // "+ New Project" starts a fresh onboarding. An earlier, unfinished one is resumed from its own
  // card ("Finish setup"), since each setup is now its own saved project.
  const startNewProject = () => navigate("/onboarding");

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-[1080px]">
        {/* Header */}
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <div className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-orange">
              WELCOME BACK, {userFirst.toUpperCase()}
            </div>
            <h1 className="mb-1 text-[28px] font-semibold tracking-[-0.02em]">Your projects</h1>
            <div className="text-sm text-muted-foreground">
              {[userName, companyLabel].filter(Boolean).join(" · ")}
            </div>
          </div>
          <Button variant="primary" size="sm" className="flex-shrink-0" onClick={startNewProject}>
            <Icons.Plus size={13} /> New Project
          </Button>
        </div>

        {active.length === 0 ? (
          <ProjectsEmptyState onCreate={startNewProject} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3.5">
            {active.map((proj) => (
              <ProjectCard
                key={proj.id}
                proj={proj}
                onOpen={() => openProject(proj)}
                setupPending={unfinished.has(proj.id)}
                menuOpen={menuFor === proj.id}
                onToggleMenu={() => setMenuFor(menuFor === proj.id ? null : proj.id)}
                onCloseMenu={() => setMenuFor(null)}
                onRename={() => startRename(proj)}
                onDuplicate={() => duplicateProject(proj)}
                onArchive={() => archiveProject(proj.id)}
                onDelete={() => setConfirmDelete(proj.id)}
                renaming={renaming === proj.id}
                renameValue={renameValue}
                renameError={renameError}
                setRenameValue={(v) => {
                  setRenameValue(v);
                  setRenameError(null);
                }}
                onCommitRename={commitRename}
                onCancelRename={() => {
                  setRenaming(null);
                  setRenameError(null);
                }}
                confirmingDelete={confirmDelete === proj.id}
                onConfirmDelete={() => deleteProject(proj.id)}
                onCancelDelete={() => setConfirmDelete(null)}
              />
            ))}
          </div>
        )}

        {/* The read-only sample project (Kettlebrook Coffee). */}
        {store.sampleProject && (
          <div className="mt-6">
            <div className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-text-3">See a finished example</div>
            <button
              onClick={() => {
                store.setActiveProjectId(store.sampleProject!.id);
                navigate("/home");
              }}
              className="flex w-full flex-col gap-1.5 rounded-xl border border-dashed border-brand-orange100 bg-brand-orangeLight/40 p-4 text-left hover:bg-brand-orangeLight sm:max-w-[620px]"
            >
              <span className="flex items-center gap-2">
                <span className="rounded bg-brand-orange700 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em] text-white">Sample</span>
                <span className="text-[15px] font-semibold text-brand-dark">{store.sampleProject.name}</span>
                <span className="text-[12.5px] text-muted-foreground">· {store.sampleProject.company}</span>
              </span>
              <span className="text-[13px] leading-[1.5] text-[#374151]">{store.sampleProject.focal_question}</span>
              <span className="text-[12px] text-muted-foreground">Every step filled in. Read-only: open it to look around, or make your own copy to edit.</span>
            </button>
          </div>
        )}

        {/* Archived section */}
        {archived.length > 0 && (
          <div className="mt-7">
            <button
              onClick={() => setShowArchived((s) => !s)}
              className="flex items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium text-muted-foreground"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={cn("transition-transform duration-[120ms]", showArchived && "rotate-90")}
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
              Archived ({archived.length})
            </button>
            {showArchived && (
              <div className="mt-2.5 rounded-xl border border-border bg-card p-1.5 shadow-card">
                {archived.map((proj, i) => (
                  <div
                    key={proj.id}
                    className={cn(
                      "flex items-center gap-2.5 px-2.5 py-2.5",
                      i < archived.length - 1 && "border-b border-[#F3F4F6]"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-muted-foreground">{proj.name}</div>
                      <div className="truncate text-[11px] text-text-3">{proj.focal_question}</div>
                    </div>
                    <button
                      onClick={() => restoreProject(proj.id)}
                      className="flex-shrink-0 border-0 bg-transparent text-xs font-medium text-brand-orange"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Project card ─────────────────────────── */

function ProjectCard({
  proj,
  setupPending,
  onOpen,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onRename,
  onDuplicate,
  onArchive,
  onDelete,
  renaming,
  renameValue,
  renameError,
  setRenameValue,
  onCommitRename,
  onCancelRename,
  confirmingDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  proj: ProjectSummary;
  onOpen: () => void;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onRename: () => void;
  /** Onboarding started but not finished — the card offers "Finish setup". */
  setupPending?: boolean;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
  renaming: boolean;
  renameValue: string;
  renameError?: string | null;
  setRenameValue: (v: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  confirmingDelete: boolean;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}) {
  const menuRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onCloseMenu();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen, onCloseMenu]);

  const n = Math.max(0, Math.min(TOTAL_STEPS, proj.stepsComplete || 0));
  const pct = Math.round((n / TOTAL_STEPS) * 100);
  const isNew = n === 0;

  return (
    <div
      onClick={() => {
        if (!renaming && !confirmingDelete) onOpen();
      }}
      className={cn(
        "relative flex flex-col gap-2.5 rounded-xl border border-border bg-white p-4 shadow-card transition-[border-color,box-shadow] duration-[120ms] hover:border-border-strong hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)]",
        renaming || confirmingDelete ? "cursor-default" : "cursor-pointer"
      )}
    >
      {/* Title row + kebab */}
      <div className="flex items-start justify-between gap-2">
        {renaming ? (
          <div className="min-w-0 flex-1">
            <Input
              autoFocus
              value={renameValue}
              aria-invalid={!!renameError}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onCommitRename();
                if (e.key === "Escape") onCancelRename();
              }}
              onBlur={onCommitRename}
              className={cn(
                "h-auto w-full px-[7px] py-[3px] text-[15px] font-semibold text-brand-dark",
                renameError ? "border-[#DC2626]" : "border-brand-orange"
              )}
            />
            {renameError && (
              <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
                {renameError}
              </span>
            )}
          </div>
        ) : (
          <div className="min-w-0 flex-1 text-[15px] font-semibold leading-[1.3] tracking-[-0.008em] text-brand-dark">{proj.name}</div>
        )}

        <div ref={menuRef} className="relative flex-shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-label="Project options"
            className="flex h-[26px] w-[26px] items-center justify-center rounded-md border-0 bg-transparent text-text-3 hover:bg-[#F5F5F5] hover:text-brand-dark"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="12" cy="5" r="1.4" />
              <circle cx="12" cy="12" r="1.4" />
              <circle cx="12" cy="19" r="1.4" />
            </svg>
          </button>

          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="slide-up absolute right-0 top-[calc(100%+4px)] z-30 w-40 rounded-[9px] border border-border bg-white p-[5px] shadow-[0_10px_28px_rgba(15,23,42,0.12)]"
            >
              {[
                { label: "Rename", action: onRename },
                { label: "Duplicate", action: onDuplicate },
                { label: "Archive", action: onArchive },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={item.action}
                  className="w-full rounded-md border-0 bg-transparent px-[9px] py-[7px] text-left text-[12.5px] text-brand-dark hover:bg-[#F5F5F5]"
                >
                  {item.label}
                </button>
              ))}
              <div className="my-1 h-px bg-[#F3F4F6]" />
              <button
                onClick={onDelete}
                className="w-full rounded-md border-0 bg-transparent px-[9px] py-[7px] text-left text-[12.5px] text-[#EF4444] hover:bg-[#FEF2F2]"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Focal question */}
      <div className="line-clamp-2 min-h-[36px] text-[12.5px] leading-[1.5] text-muted-foreground [text-wrap:pretty]">
        {setupPending ? "Setup isn't finished yet. Pick up where you left off." : proj.focal_question || "No focal question set yet."}
      </div>

      {/* Progress */}
      <div>
        <div className="mb-[5px] flex items-center justify-between">
          <span className={cn("text-[11.5px]", isNew || setupPending ? "font-semibold text-brand-orange" : "font-medium text-muted-foreground")}>
            {setupPending ? "Finish setup →" : isNew ? "Not started" : `${n} of ${TOTAL_STEPS} steps complete`}
          </span>
          {!isNew && <span className="font-mono text-[11px] text-text-3">{pct}%</span>}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-border">
          <div className={cn("h-full rounded-full", isNew ? "bg-border" : "bg-brand-orange")} style={{ width: (isNew ? 4 : pct) + "%" }} />
        </div>
      </div>

      {/* Footer */}
      <div className="mt-0.5 flex items-center justify-between text-[11px] text-text-3">
        <span>{proj.industry || "—"}</span>
        <span>Edited {fmtRelative(proj.lastEdited)}</span>
      </div>

      {confirmingDelete && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[11px] bg-white/[0.97] p-4 text-center backdrop-blur-[1px]"
        >
          <div className="text-[12.5px] text-[#991B1B]">Delete &quot;{proj.name}&quot; permanently?</div>
          <div className="flex gap-2">
            <button onClick={onConfirmDelete} className="rounded-md border-0 bg-[#EF4444] px-3 py-1.5 text-[12.5px] font-semibold text-white">
              Delete
            </button>
            <button onClick={onCancelDelete} className="rounded-md border border-border bg-white px-3 py-1.5 text-[12.5px] text-brand-dark">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── Empty state ─────────────────────────── */

function ProjectsEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3.5 rounded-xl border border-border bg-white p-14 text-center shadow-card">
      <div className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-brand-orangeLight">
        <Icons.Compass size={22} stroke="#F97316" />
      </div>
      <div>
        <h3 className="mb-1.5 text-lg font-semibold text-brand-dark">Start your first scenario project</h3>
        <p className="mx-auto max-w-[380px] text-sm leading-[1.55] text-muted-foreground">
          Give it a focal question — the strategic decision you&apos;re trying to make — and we&apos;ll guide you through Schwartz&apos;s
          methodology from there.
        </p>
      </div>
      <Button variant="primary" size="sm" onClick={onCreate}>
        <Icons.Plus size={12} /> New Project
      </Button>
    </div>
  );
}

