"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

/** Clamp a page index to the pages that exist for `total` items. */
export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return Math.min(Math.max(0, page), pages - 1);
}

/**
 * "1–8 of 23 · ‹ Previous · 1 / 3 · Next ›" footer for a card's list. Renders nothing when
 * everything fits on one page.
 */
export function Pager({
  page,
  total,
  pageSize,
  onPage,
  noun,
}: {
  page: number; // already clamped
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  noun: string; // plural, e.g. "events"
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, from + pageSize - 1);
  return (
    <nav aria-label={`${noun} pages`} className="mt-2 flex items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5 text-[12px] text-text-3">
      <span>
        {from}–{to} of {total} {noun}
      </span>
      <span className="flex items-center gap-1">
        <Button variant="ghost" size="sm" className="px-2" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">
          ‹ Previous
        </Button>
        <span className="px-1 font-mono text-[11.5px] text-[#374151]" aria-live="polite">
          {page + 1} / {pages}
        </span>
        <Button variant="ghost" size="sm" className="px-2" disabled={page === pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page">
          Next ›
        </Button>
      </span>
    </nav>
  );
}
