import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The app's own font sizes (tailwind.config.ts › fontSize). Without this, tailwind-merge reads
// text-ui as a colour and drops it when a colour like text-danger comes after it.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["2xs", "meta", "ui", "body", "title-sm", "title"] } },
});

/** shadcn/ui class-merge helper. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
