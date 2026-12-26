"use client";

// Onboarding v3 building blocks shared by /onboarding and Settings › Project
// (design/handoff/2026-12-25/prototype/components/v3-onboarding.jsx): the horizon cards, the
// required industry select, the AI speech bubble and the auto-growing text area. Ported for
// layout and copy; styling uses the app's Tailwind tokens.
import * as React from "react";
import { cn } from "@/lib/utils";
import { HORIZONS, INDUSTRIES, horizonYears, type Horizon } from "@/lib/onboarding/config";

export const FIELD_LABEL = "mb-1.5 block text-[13px] font-medium leading-[1.45] text-brand-dark";
export const INPUT_CLASS =
  "w-full rounded-md border border-border bg-white px-3 py-2.5 text-sm outline-none transition-[border,box-shadow] duration-150 placeholder:text-text-3 focus:border-brand-orange focus:shadow-[0_0_0_3px_rgba(249,115,22,0.2)] disabled:cursor-not-allowed disabled:opacity-60";

export function HorizonCards({
  value,
  onChange,
  legend,
  note,
  disabled,
}: {
  value: Horizon;
  onChange: (h: Horizon) => void;
  legend: string;
  /** Text after the "run to 2031–2036" span — differs between onboarding and Settings. */
  note: (span: string) => React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className={FIELD_LABEL}>{legend}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {HORIZONS.map(([k, label, sub]) => {
          const on = value === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onChange(k)}
              className={cn(
                "rounded-[10px] border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed",
                on ? "border-brand-orange bg-brand-orangeLight" : "border-border bg-white hover:border-border-strong"
              )}
            >
              <span className="block text-sm font-semibold text-brand-dark">{label}</span>
              <span className="mt-0.5 block text-[11.5px] text-muted-foreground">{sub}</span>
            </button>
          );
        })}
      </div>
      <span className="mt-1.5 block text-xs text-muted-foreground">{note(horizonYears(value).span)}</span>
    </fieldset>
  );
}

/** Required, no default: starts on the disabled "Choose your industry" placeholder. */
export function IndustrySelect({
  value,
  onChange,
  invalid,
  error,
  disabled,
  id = "industry",
}: {
  value: string | null;
  onChange: (v: string) => void;
  invalid: boolean;
  error: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <label className="block" htmlFor={id}>
      <span className={FIELD_LABEL}>
        Industry{" "}
        <span className="text-[#B91C1C]" aria-hidden="true">
          *
        </span>
      </span>
      <select
        id={id}
        required
        aria-required="true"
        aria-invalid={invalid}
        disabled={disabled}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT_CLASS, value ? "text-brand-dark" : "text-muted-foreground", invalid && "border-[#DC2626]")}
      >
        <option value="" disabled>
          Choose your industry
        </option>
        {INDUSTRIES.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      {invalid && (
        <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
          {error}
        </span>
      )}
    </label>
  );
}

export function Bubble({ from, children }: { from: "ai" | "user"; children: React.ReactNode }) {
  const ai = from === "ai";
  return (
    <div className={cn("flex", ai ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[90%] rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-[1.55]",
          ai ? "border border-brand-orange100 bg-brand-orangeLight text-[#7C2D12]" : "bg-brand-dark text-white"
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** The narrative editor's auto-growing section. `big` = the highlighted focal question. */
export function AutoText({
  label,
  value,
  onChange,
  rows = 2,
  big,
  hint,
  readOnly,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  big?: boolean;
  hint?: React.ReactNode;
  readOnly?: boolean;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + 2 + "px";
    }
  }, [value]);
  return (
    <label className="flex flex-col gap-1.5">
      <span className={cn("font-mono text-[11px] tracking-[0.06em]", big ? "text-brand-orange700" : "text-[#4B5563]")}>{label}</span>
      <textarea
        ref={ref}
        rows={rows}
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "resize-none overflow-hidden rounded-[10px] border leading-[1.6] text-brand-dark outline-none transition-colors focus:border-brand-orange focus:bg-white",
          big ? "border-brand-orange100 bg-brand-orangeLight px-3 py-2.5 text-base font-semibold" : "-mx-2 border-transparent bg-transparent px-2 py-1.5 text-sm",
          readOnly && "cursor-default focus:border-transparent"
        )}
      />
      {hint}
    </label>
  );
}
