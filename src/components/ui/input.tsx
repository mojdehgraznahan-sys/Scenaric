import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * The one look for text fields: Input, Textarea, the hand-written <select>s and
 * project-setup's INPUT_CLASS all use it. Compact fields add their own padding on top.
 */
export const inputClass =
  "w-full rounded-md border border-border bg-white px-3 py-2.5 text-sm outline-none transition-[border,box-shadow] duration-150 placeholder:text-text-3 focus:border-brand-orange focus:shadow-focus disabled:cursor-not-allowed disabled:opacity-60";

// Mirrors the prototype .input: orange focus ring (3px) + orange border on focus.
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          inputClass,
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
