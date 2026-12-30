// PageHeader: the one title row for every page: the page's title, a one-line subtitle under it,
// and the page's buttons on the right (wrapping under the title on narrow screens). Pages put it
// at the top of their first card or straight on the page background.
import * as React from "react";
import { cn } from "@/lib/utils";

/** For pages whose title row has its own layout (Futures' year picker, Signals' toolbar): the same
 * title and subtitle look as PageHeader. */
export const PAGE_TITLE = "m-0 text-title font-semibold tracking-[-0.02em] text-brand-dark";
export const PAGE_SUBTITLE = "mt-1 max-w-[640px] text-body leading-[1.5] text-muted-foreground";

export interface PageHeaderProps {
  /** Small orange line above the title ("WELCOME BACK, SAM"). */
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Buttons for the page, right-aligned. */
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ eyebrow, title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 font-mono text-meta font-medium uppercase tracking-[0.06em] text-brand-orange">{eyebrow}</div>}
        <h1 className={PAGE_TITLE}>{title}</h1>
        {subtitle && <div className={PAGE_SUBTITLE}>{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
