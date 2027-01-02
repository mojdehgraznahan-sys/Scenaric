"use client";

// TopBar — Tailwind/token-driven. Hidden on storyline/matrix/narrative (full-bleed pages);
// the (app) shell decides when to render it.
//
// The mockup's search box and notification bell were removed (2026-12-27): neither did anything,
// and the bell always showed an unread dot. Bring them back only once they're wired up.
import { useStore } from "@/lib/store";
import { stepLabel, stepNumber, type StepId } from "@/lib/step-tracker";

// "3 · Signals": the step's number, as in the left nav and on Home (beta feedback 2027-01-01).
const numbered = (id: StepId) => `${stepNumber(id)} · ${stepLabel(id)}`;

// Breadcrumb labels for the TopBar's left segment (short trail, not the page's own
// large title). Each page still renders its own big heading below the TopBar.
const TITLES: Record<string, string> = {
  projects: "All Projects",
  home: "Home",
  dashboard: "Home",
  // Same names as the left nav and the Home tracker (step-tracker.ts).
  setup: numbered("focal_question"),
  knowledge: numbered("knowledge"),
  signals: numbered("signals"),
  matrix: numbered("matrix"),
  futures: numbered("futures"),
  // Part of step 5: a view of the four futures.
  storyline: `${numbered("futures")} · Storyline`,
  strategy: numbered("strategy"),
  monitoring: numbered("monitoring"),
  settings: "Settings",
  glossary: "Glossary",
  admin: "Admin · All workspaces",
};

export function TopBar({ page }: { page: string }) {
  const store = useStore();
  return (
    <div className="flex h-topbar flex-shrink-0 items-center gap-3 border-b border-border bg-white px-5">
      <div className="text-sm font-semibold tracking-[-0.01em]">{page === "projects" || page === "admin" || page === "glossary" ? "Scenaric.ai" : store.project.name}</div>
      {page !== "projects" && (
        <div className="ml-2 flex items-center gap-1 font-mono text-xs text-text-3">
          <span>/</span>
          <span>{TITLES[page] || "Scenaric"}</span>
        </div>
      )}
    </div>
  );
}
