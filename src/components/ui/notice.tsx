// Notice and FieldError: the one look for messages inside a page.
//   <Notice tone="danger">Couldn't save. Try again.</Notice>   a boxed message in a card or form
//   <FieldError>Pick an industry.</FieldError>                 the line under a field
// Toasts (lib/toast.ts) are for brief confirmations that don't need to stay on screen.
import * as React from "react";
import { cn } from "@/lib/utils";

export type NoticeTone = "danger" | "warning" | "success" | "info";

const TONE: Record<NoticeTone, string> = {
  danger: "border-danger-border bg-danger-bg text-danger",
  warning: "border-warning-border bg-warning-bg text-warning",
  success: "border-success-border bg-success-bg text-success",
  info: "border-info-border bg-info-bg text-info",
};

export interface NoticeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  tone?: NoticeTone;
  /** Optional bold first line. */
  title?: React.ReactNode;
}

export function Notice({ tone = "info", title, className, children, ...props }: NoticeProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-md border px-3 py-2 text-ui leading-[1.5]", TONE[tone], className)}
      {...props}
    >
      {title && <div className="font-semibold">{title}</div>}
      {children}
    </div>
  );
}

export function FieldError({ className, children, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  if (!children) return null;
  return (
    <span role="alert" className={cn("mt-1 block text-xs leading-[1.45] text-danger", className)} {...props}>
      {children}
    </span>
  );
}
