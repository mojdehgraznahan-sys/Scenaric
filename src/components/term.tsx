"use client";

// A method term with its one-line explanation (glossary.ts) on hover, keyboard focus or tap.
// Shown with a light dotted underline; it never changes the layout. Don't put it inside another
// button: for button and tab labels use title={define(id)} instead.
import * as React from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { define, type TermId } from "@/lib/glossary";

export function Term({ id, children, className }: { id: TermId; children: React.ReactNode; className?: string }) {
  // Controlled so a tap (touch screens have no hover) opens it too.
  const [open, setOpen] = React.useState(false);
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            role="button"
            aria-label={`${typeof children === "string" ? children : id}: ${define(id)}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((o) => !o);
            }}
            className={cn("cursor-help underline decoration-dotted decoration-1 underline-offset-[3px] decoration-[#9CA3AF]", className)}
          >
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-[280px] whitespace-normal text-[12px] font-normal leading-[1.45]">{define(id)}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
