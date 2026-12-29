// PageHeader: the one title row for every page: the page's title, a one-line subtitle under it,
// and the page's buttons on the right (wrapping under the title on narrow screens). Pages put it
// at the top of their first card or straight on the page background.
import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Buttons for the page, right-aligned. */
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="m-0 text-title font-semibold tracking-[-0.02em] text-brand-dark">{title}</h1>
        {subtitle && <div className="mt-1 max-w-[640px] text-body leading-[1.5] text-muted-foreground">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
