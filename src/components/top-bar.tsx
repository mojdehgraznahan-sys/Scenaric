"use client";

// TopBar — Tailwind/token-driven. Hidden on storyline/matrix/narrative (full-bleed pages);
// the (app) shell decides when to render it.
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { stepLabel } from "@/lib/step-tracker";

// Breadcrumb labels for the TopBar's left segment (short trail, not the page's own
// large title). Each page still renders its own big heading below the TopBar.
const TITLES: Record<string, string> = {
  projects: "All Projects",
  home: "Home",
  dashboard: "Home",
  // Same names as the left nav and the Home tracker (step-tracker.ts).
  knowledge: stepLabel("knowledge"),
  signals: stepLabel("signals"),
  matrix: stepLabel("matrix"),
  futures: stepLabel("futures"),
  storyline: "Storyline",
  strategy: stepLabel("strategy"),
  monitoring: stepLabel("monitoring"),
  settings: "Settings",
  admin: "Admin · All workspaces",
};

export function TopBar({ page }: { page: string }) {
  const store = useStore();
  return (
    <div className="flex h-topbar flex-shrink-0 items-center gap-3 border-b border-border bg-white px-5">
      <div className="text-sm font-semibold tracking-[-0.01em]">{page === "projects" || page === "admin" ? "Scenaric.ai" : store.project.name}</div>
      {page !== "projects" && (
        <div className="ml-2 flex items-center gap-1 font-mono text-xs text-text-3">
          <span>/</span>
          <span>{TITLES[page] || "Scenaric"}</span>
        </div>
      )}
      <div className="ml-auto flex items-center gap-2">
        <div className="relative">
          <Icons.Search size={14} stroke="#9CA3AF" className="absolute left-2.5 top-[9px]" />
          <input
            placeholder="Search…"
            className="h-8 w-[220px] rounded-md border border-border bg-white pl-[30px] pr-3 text-sm outline-none transition-[border,box-shadow] duration-150 placeholder:text-text-3 focus:border-brand-orange focus:shadow-[0_0_0_3px_rgba(249,115,22,0.2)]"
          />
        </div>
        <Button variant="ghost" size="sm" className="relative h-8 w-8 p-[7px]">
          <Icons.Bell size={14} />
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-brand-orange" />
        </Button>
      </div>
    </div>
  );
}
