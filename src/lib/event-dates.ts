// Event dates, saved and shown exactly as entered (2026-12-27, beta feedback "event dates save as
// entered"). "Today" is the user's own calendar day, not UTC's (which is a different day in the
// evening in the Americas and the morning in Asia), and a saved date shows its day.

/** Today as YYYY-MM-DD in the user's own time zone. */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-03-14" → "14 Mar 2026". A plain date (no time zone), so it never shifts a day. */
export function formatEventDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_ABBR[m - 1]} ${y}`;
}

/** What an event shows for its date: the day it happened, the window typed in, or that there isn't one. */
export function eventDateLabel(e: { status: "observed" | "possible"; occurred_on: string | null; window_label: string | null }): string {
  if (e.occurred_on) return formatEventDate(e.occurred_on);
  const w = e.window_label?.trim();
  if (w) return w;
  return e.status === "observed" ? "Date not recorded" : "No date yet";
}
