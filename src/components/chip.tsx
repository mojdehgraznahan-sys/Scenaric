// STEEP category chip — reproduces the prototype .chip-* classes. Reused across
// Knowledge Base, Signals, and signal cards.
import { cn } from "@/lib/utils";
import type { SteepCategory } from "@/lib/types";

const CHIP_CLASS: Record<SteepCategory, string> = {
  Social: "bg-[#F5F3FF] text-steep-social border-[rgba(139,92,246,0.25)]",
  Technology: "bg-info-bg text-steep-technology border-[rgba(59,130,246,0.25)]",
  Economic: "bg-success-bg text-steep-economic border-[rgba(16,185,129,0.25)]",
  Ecological: "bg-[#F0FDFA] text-steep-ecological border-[rgba(20,184,166,0.25)]",
  Political: "bg-danger-bg text-steep-political border-[rgba(239,68,68,0.25)]",
};

export function Chip({
  category,
  className,
  children,
}: {
  category: SteepCategory;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-[9px] py-[3px] text-meta font-medium",
        CHIP_CLASS[category],
        className
      )}
    >
      {children ?? category}
    </span>
  );
}
