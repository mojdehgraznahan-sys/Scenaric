"use client";

// Modal: the shell for the app's larger pop-ups (Build futures, Re-axis, Past futures, the Futures
// detail and the Signals event drawer). Built on Radix Dialog like ui/dialog.tsx, so every pop-up
// gets the same backdrop and layering, closes on Escape and a click outside, keeps keyboard focus
// inside, and stops the page behind from scrolling. Small confirm-style pop-ups keep using
// DialogContent directly; both share MODAL_OVERLAY.
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

/** The one backdrop behind every pop-up. */
export const MODAL_OVERLAY =
  "fixed inset-0 z-[1000] bg-[rgba(30,27,46,0.40)] backdrop-blur-[4px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";

const PANEL: Record<"center" | "drawer", string> = {
  center: "slide-up relative flex max-h-[calc(100vh-48px)] w-full flex-col rounded-xl bg-white shadow-modal",
  drawer:
    "slide-up fixed bottom-4 right-4 top-4 flex w-[min(420px,calc(100%-2rem))] flex-col overflow-y-auto rounded-[18px] border border-border bg-white shadow-drawer",
};

export interface ModalProps {
  /** Defaults to true, for pop-ups that are only rendered while open. */
  open?: boolean;
  onClose: () => void;
  /** What the pop-up is, for screen readers (it isn't shown). */
  label: string;
  /** False while work is in progress: Escape and clicks outside then do nothing. */
  dismissable?: boolean;
  /** center: a card in the middle of the screen. drawer: a panel down the right side. */
  variant?: "center" | "drawer";
  /** Classes for the panel itself (width, padding, gap). */
  className?: string;
  /** Classes for the full-screen layer that positions the panel (e.g. a different inset). */
  containerClassName?: string;
  children: React.ReactNode;
}

export function Modal({ open = true, onClose, label, dismissable = true, variant = "center", className, containerClassName, children }: ModalProps) {
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && dismissable) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={MODAL_OVERLAY} />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Focus the pop-up itself rather than its first button, as before the move to Radix: no
          // stray focus ring on open, and Enter shortcuts (Build futures) don't also press a button.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
          // The layer covers the screen, so a click on it (not on the panel) is a click outside.
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && dismissable) onClose();
          }}
          className={cn("fixed inset-0 z-[1001] outline-none", variant === "center" && "flex items-center justify-center p-6", containerClassName)}
        >
          <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
          <div className={cn(PANEL[variant], className)}>{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
