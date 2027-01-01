// When a step page has what it needs, and what it may honestly claim (beta feedback 2026-12-27:
// Futures said "All rated" with no futures, the Matrix said "All forces placed" with no forces).
// Pure functions so the rules are tested; the pages only render the result.

/** Forces the Matrix can place: both ends named. */
export function placeableForceCount(forces: { poleA?: string | null; poleB?: string | null }[]): number {
  return forces.filter((f) => !!(f.poleA?.trim() && f.poleB?.trim())).length;
}

/** The Matrix needs two placeable forces to shape four futures. */
export const MIN_FORCES_FOR_MATRIX = 2;

export type RatingStatus = { kind: "no_futures" } | { kind: "unrated"; count: number } | { kind: "all_rated" };

/** "All rated" only when there is at least one future and every one has a rating. */
export function ratingStatus(futures: { desirability: number | null | undefined }[]): RatingStatus {
  if (futures.length === 0) return { kind: "no_futures" };
  const count = futures.filter((f) => f.desirability == null).length;
  return count > 0 ? { kind: "unrated", count } : { kind: "all_rated" };
}

/** The Matrix tray's heading: never "All forces placed" when there are no forces. */
export function trayHeading(total: number, unplaced: number): string {
  if (total === 0) return "No signals yet";
  return unplaced > 0 ? `To place (${unplaced})` : "All signals placed";
}
