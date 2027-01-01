// Labels for a walk-back step's basis (Phase 4 of design/2027-01-01-signals-events-flow): a step
// that reuses an event the team kept on Signals, or one the AI imagined that nobody wrote down.
// Ordinary new steps carry no label.
import type { ChainEventResult } from "@/lib/actions/ai-futures";

export function ChainStepBadge({ basis, className }: { basis: ChainEventResult["basis"]; className?: string }) {
  if (basis === "evidence")
    return <span className={`inline-flex w-fit rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em] bg-info-bg text-info ${className ?? ""}`}>From your signals</span>;
  if (basis === "imagined")
    return <span className={`inline-flex w-fit rounded px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.04em] bg-[#F5F3FF] text-[#6D28D9] ${className ?? ""}`}>💡 AI idea</span>;
  return null;
}

/** "3 of 7 steps come from your signals. 2 are ideas you might not have considered." */
export function chainBasisSummary(events: Pick<ChainEventResult, "basis">[]): string | null {
  const fromSignals = events.filter((e) => e.basis === "evidence").length;
  const imagined = events.filter((e) => e.basis === "imagined").length;
  if (fromSignals === 0 && imagined === 0) return null;
  const parts: string[] = [];
  if (fromSignals > 0) parts.push(`${fromSignals} of ${events.length} steps come from your signals.`);
  if (imagined > 0) parts.push(`${imagined} ${imagined === 1 ? "is an idea" : "are ideas"} you might not have considered.`);
  return parts.join(" ");
}
