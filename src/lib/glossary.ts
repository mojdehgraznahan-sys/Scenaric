// One-line, plain-English explanations of the method's terms (2026-12-27, beta feedback:
// "one-line explanations for Predetermined, Critical uncertainty, Driving force, Wind tunnel and
// similar terms where they appear"). Written once here and shown through <Term> (term.tsx) or a
// title, so a word reads the same on every page. Rules: one line (about 140 characters at most),
// plain words, no method jargon inside a definition, no author or book names.

export const GLOSSARY = {
  focal_question: "The one question about the future your strategy has to answer.",
  force: "Something that could shape your future and could still go two different ways by your horizon.",
  steep: "Five kinds of signal: Social, Technology, Economic, Ecological and Political.",
  poles: "The two opposite outcomes a signal could reach by your horizon.",
  event: "Something that happened, or could happen, that pulls a signal toward one of its two ends.",
  wildcard: "An unlikely event that would change a lot if it happened.",
  predetermined: "Matters a lot, and you can already tell which way it will go. It holds true in every future.",
  critical_uncertainty: "Matters a lot and could genuinely go either way. Your two axes are chosen from these.",
  monitor_zone: "Smaller in impact, but could go either way. Worth keeping an eye on.",
  background_zone: "Smaller in impact, and predictable. Unlikely to change your plans.",
  axis: "One of the two signals your four futures are built from. Each future takes one end of each.",
  future: "One of four different but plausible worlds in your target year, built from the ends of your two axes.",
  desirability: "How much your team would want a future, from Must avoid to Ideal. The highest-rated becomes the target.",
  target: "The future your team rates highest. Monitoring and Strategy steer toward it.",
  storyline: "Walking back from a future to today: the chain of events that would have to happen for it to arrive.",
  momentum: "How the evidence for a future has moved recently. It is relative evidence, not a probability.",
  route_health: "Whether the evidence is moving toward or away from your target future.",
  lever: "An event on the way to your target, grouped by what you can do: shape it, influence it or watch it.",
  blocker: "An event that pulls toward a different future. Reduce it, or hedge against it.",
  no_regret: "A move that pays off in all four futures, so it's safe to make now.",
  shaping: "A move that makes the events leading to your target more likely.",
  hedge: "A fallback that protects you if things move toward a future you don't want.",
  wind_tunnel: "Testing each strategic option against all four futures to see where it holds up.",
  robust: "Works in at least three of the four futures.",
  partial: "Works in some of the futures, but fewer than three.",
  depends_on_target: "Works in your target future but not in most of the others, so it's a bet on the target.",
  hedge_option: "Doesn't work in your target future. Useful only as a fallback if another future arrives.",
} as const;

export type TermId = keyof typeof GLOSSARY;

export function define(id: TermId): string {
  return GLOSSARY[id];
}

/* ─────────────────────────── The Glossary page (/glossary) ─────────────────────────── */

// Groups in the order users meet the terms, matching the steps.
export const GLOSSARY_GROUPS = ["Setup", "Signals", "Matrix", "Futures", "Monitoring", "Strategy"] as const;
export type GlossaryGroup = (typeof GLOSSARY_GROUPS)[number];

export interface GlossaryEntry {
  id: TermId;
  name: string;
  group: GlossaryGroup;
  // Where the term is used, for "Where you'll see it".
  where: { label: string; route: string };
}

const at = (label: string, route: string) => ({ label, route });

const META: Record<TermId, Omit<GlossaryEntry, "id">> = {
  focal_question: { name: "Focal question", group: "Setup", where: at("Settings › Project", "/settings#focal-question") },
  force: { name: "Signal (also called a driving force)", group: "Signals", where: at("Signals", "/signals") },
  steep: { name: "STEEP", group: "Signals", where: at("Signals", "/signals") },
  poles: { name: "The two ends of a signal", group: "Signals", where: at("Signals", "/signals") },
  event: { name: "Event", group: "Signals", where: at("Signals", "/signals") },
  wildcard: { name: "Wildcard", group: "Signals", where: at("Signals", "/signals") },
  critical_uncertainty: { name: "Critical uncertainty (Shapes your futures)", group: "Matrix", where: at("Matrix", "/matrix") },
  predetermined: { name: "Predetermined (Plan around it)", group: "Matrix", where: at("Matrix", "/matrix") },
  monitor_zone: { name: "Keep an eye on it", group: "Matrix", where: at("Matrix", "/matrix") },
  background_zone: { name: "Set aside", group: "Matrix", where: at("Matrix", "/matrix") },
  axis: { name: "Axis", group: "Matrix", where: at("Matrix", "/matrix") },
  future: { name: "Future", group: "Futures", where: at("Futures", "/futures") },
  desirability: { name: "Desirability", group: "Futures", where: at("Futures", "/futures") },
  target: { name: "Target future", group: "Futures", where: at("Monitoring", "/monitoring") },
  storyline: { name: "Storyline (walking back)", group: "Futures", where: at("Storyline", "/storyline") },
  momentum: { name: "Momentum", group: "Monitoring", where: at("Monitoring", "/monitoring") },
  route_health: { name: "Route health", group: "Monitoring", where: at("Strategy", "/strategy") },
  lever: { name: "Lever", group: "Strategy", where: at("Strategy › Plan", "/strategy?tab=plan") },
  blocker: { name: "Blocker", group: "Strategy", where: at("Strategy › Plan", "/strategy?tab=plan") },
  no_regret: { name: "No-regret move", group: "Strategy", where: at("Strategy › Plan", "/strategy?tab=plan") },
  shaping: { name: "Shaping move", group: "Strategy", where: at("Strategy › Plan", "/strategy?tab=plan") },
  hedge: { name: "Hedge", group: "Strategy", where: at("Strategy › Plan", "/strategy?tab=plan") },
  wind_tunnel: { name: "Wind tunnel", group: "Strategy", where: at("Strategy › Wind tunnel", "/strategy?tab=wind") },
  robust: { name: "Robust", group: "Strategy", where: at("Strategy › Wind tunnel", "/strategy?tab=wind") },
  partial: { name: "Partial", group: "Strategy", where: at("Strategy › Wind tunnel", "/strategy?tab=wind") },
  depends_on_target: { name: "Depends on target", group: "Strategy", where: at("Strategy › Wind tunnel", "/strategy?tab=wind") },
  hedge_option: { name: "Hedge (option)", group: "Strategy", where: at("Strategy › Wind tunnel", "/strategy?tab=wind") },
};

/** Every term for the Glossary page, grouped in step order. */
export const GLOSSARY_ENTRIES: GlossaryEntry[] = GLOSSARY_GROUPS.flatMap((g) =>
  (Object.keys(META) as TermId[]).filter((id) => META[id].group === g).map((id) => ({ id, ...META[id] }))
);

/** The term's anchor on the Glossary page: /glossary#wind-tunnel. */
export const glossaryAnchor = (id: TermId) => id.replace(/_/g, "-");
