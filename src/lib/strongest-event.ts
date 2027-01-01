// The one event that makes a signal concrete while it's being placed on the Matrix
// (design/2027-01-01-signals-events-flow Phase 7): "Will borrowing get cheaper or dearer?
// e.g. Central bank raises rates twice". Used by the Matrix (tray chips, the selected card),
// "Help me place" and "Why is this signal where it is?", so they all name the same event.
//
// The choice: an end's chosen Matrix headline first; else the highest impact; on a tie, one that
// has happened over one that could. Wildcards are left out: they sit off the Matrix. The first
// of equals wins, so the pick is stable.

export interface EventCandidate {
  id: string;
  title: string;
  status: "observed" | "possible";
  impact?: number | null;
  wildcard?: boolean;
  /** Which end of the signal it pushes toward. */
  side: "a" | "b";
}

export function strongestEvent<T extends EventCandidate>(candidates: T[], headlineIds: ReadonlySet<string>): T | null {
  const usable = candidates.filter((c) => !c.wildcard);
  if (usable.length === 0) return null;
  const score = (c: T) => (headlineIds.has(c.id) ? 1000 : 0) + (c.impact ?? 0) * 10 + (c.status === "observed" ? 1 : 0);
  return usable.reduce((best, c) => (score(c) > score(best) ? c : best));
}
