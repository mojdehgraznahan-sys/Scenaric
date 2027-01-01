// Shape rules for an AI-drafted event title (Stage 4 of onboarding v3: draftEventsForForce).
// Same bar ai-signals-derive.ts's deriveEventsForForce already applies: ONE occurrence — an
// actor and an action, 18 words or fewer, no hedging ("may", "could", …), never a trend.
// Pure so vitest covers it.

const HEDGE_WORDS = ["may", "could", "might", "increasingly", "trend", "trends"];
export const MAX_EVENT_TITLE_WORDS = 18;

/** Null when the title reads as a single, checkable occurrence; otherwise why not. */
export function eventTitleProblem(title: string): string | null {
  const t = title.trim();
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 3) return "too short to name an actor and an action";
  if (words.length > MAX_EVENT_TITLE_WORDS) return `longer than ${MAX_EVENT_TITLE_WORDS} words`;
  const lower = t.toLowerCase();
  const hedge = HEDGE_WORDS.find((w) => new RegExp(`\\b${w}\\b`).test(lower));
  if (hedge) return `hedges ("${hedge}") instead of naming an occurrence`;
  if (/^(rising|growing|increasing|declining|falling)\b/i.test(t)) return "describes a trend, not an occurrence";
  return null;
}

export type EventBasis = "source" | "knowledge_base" | "story" | "imagined";

export const EVENT_BASIS_LABELS: Record<EventBasis, string> = {
  source: "Research",
  knowledge_base: "Knowledge Base",
  story: "Your story",
  imagined: "Imagined",
};

/** What a confirmed event's `source` text says, so its basis stays visible after confirmation. */
export function eventSourceText(basis: EventBasis | null, citation: { title: string | null; url: string | null }): string | null {
  if (basis === "imagined") return "Imagined by AI: no source, a prompt to think wider";
  if (basis === "story") return "From your onboarding story";
  if (citation.url) return `${citation.title ?? "Source"} — ${citation.url}`;
  return citation.title;
}

// ─────────────── Near-duplicate titles (2026-12-26) ───────────────
// Drafted events were repeating under every force: each draft only saw its own force's events,
// and the "already exists" check was an exact lower-cased match, so a reworded copy slipped
// through. These compare the CONTENT words of two titles: same words in a different order, an
// extra adjective, or a plural still count as the same event.

const STOP_WORDS = new Set(
  "a an the of to in on for by with and or its it is are be as at from into than that this their our new first more over under up down out per via".split(" ")
);

/** The content words of a title: lower-cased, punctuation dropped, stop words out, crude singular. */
export function eventTitleWords(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  return new Set(words);
}

/**
 * True when two titles name the same event: identical content words, or at least 60% of them
 * shared (Jaccard), or all of the shorter title's content words (3+) appear in the longer one.
 */
export function isNearDuplicateTitle(a: string, b: string): boolean {
  const x = eventTitleWords(a);
  const y = eventTitleWords(b);
  if (x.size === 0 || y.size === 0) return false;
  let shared = 0;
  x.forEach((w) => {
    if (y.has(w)) shared++;
  });
  const union = x.size + y.size - shared;
  if (shared / union >= 0.6) return true;
  const smaller = Math.min(x.size, y.size);
  return smaller >= 3 && shared === smaller;
}

/** The first title in `existing` that `title` duplicates, if any. */
export function findNearDuplicate(title: string, existing: string[]): string | null {
  return existing.find((e) => isNearDuplicateTitle(title, e)) ?? null;
}
