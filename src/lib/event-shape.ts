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
  source: "Source",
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
