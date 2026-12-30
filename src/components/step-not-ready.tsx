"use client";

// Shown on a step page that can't do its job yet: what the page is for, what has to happen
// first, and a button that goes there (beta feedback 2026-12-27). Text comes from
// STEP_PAGE_COPY in step-tracker.ts, so every page explains itself the same way.
//   variant "page":   the page's whole body (nothing else to show yet)
//   variant "banner": a strip above content that is partly usable
import { Button } from "@/components/ui/button";
import { Icons } from "@/lib/icons";
import { useNavigate } from "@/lib/use-navigate";
import { STEP_PAGE_COPY, type StepNeed, type StepPageId } from "@/lib/step-tracker";
import { PAGE_TITLE } from "@/components/ui/page-header";

export function StepNotReady({
  page,
  need,
  variant = "page",
}: {
  page: Exclude<StepPageId, "focal_question">;
  // Overrides the page's usual prerequisite when a different one is missing.
  need?: StepNeed;
  variant?: "page" | "banner";
}) {
  const navigate = useNavigate();
  const copy = STEP_PAGE_COPY[page];
  const n = need ?? copy.needs;
  if (!n) return null;

  if (variant === "banner") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning-border bg-warning-bg px-3.5 py-2.5 text-body leading-[1.5] text-warning">
        <span>
          <b className="font-semibold">First:</b> {n.text}
        </span>
        <Button variant="primary" size="sm" onClick={() => navigate(n.route)}>
          {n.button} <Icons.ArrowRight size={12} />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
      <h1 className={PAGE_TITLE}>{copy.title}</h1>
      <p className="m-0 max-w-[620px] text-body leading-[1.55] text-muted-foreground">{copy.does}</p>
      <div className="flex w-full max-w-[620px] flex-col gap-1 rounded-[10px] border border-dashed border-border bg-bg px-4 py-3">
        <span className="eyebrow">What has to happen first</span>
        <span className="text-body leading-[1.5] text-brand-dark">{n.text}</span>
      </div>
      <Button variant="primary" size="sm" onClick={() => navigate(n.route)}>
        {n.button} <Icons.ArrowRight size={12} />
      </Button>
    </div>
  );
}
