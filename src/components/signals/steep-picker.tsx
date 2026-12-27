"use client";

// Choose a STEEP category (Add force, Add event). The chosen one is unmistakable: full colour, a
// ring and a ✓, while the others fade until hovered (2026-12-27, beta feedback: "the selected
// STEEP category is clearly highlighted"). Nothing is chosen until the user picks one.
import { cn } from "@/lib/utils";
import { Chip } from "@/components/chip";
import type { SteepCategory } from "@/lib/types";

export const STEEP_CATEGORIES: SteepCategory[] = ["Social", "Technology", "Economic", "Ecological", "Political"];

export function SteepPicker({
  value,
  onChange,
  label = "Category",
  disabled = false,
}: {
  value: SteepCategory | null;
  onChange: (c: SteepCategory) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {STEEP_CATEGORIES.map((c) => {
        const on = value === c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(c)}
            className={cn(
              "relative rounded-full border-0 bg-transparent p-0 transition-[opacity,filter] duration-150",
              on ? "opacity-100 ring-2 ring-brand-dark ring-offset-2" : value ? "opacity-40 saturate-50 hover:opacity-80 hover:saturate-100" : "opacity-90 hover:opacity-100"
            )}
          >
            <Chip category={c} />
            {on && (
              <span aria-hidden className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-brand-dark text-[10px] font-bold text-white">
                ✓
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
