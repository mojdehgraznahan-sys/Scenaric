// One-line, plain-English explanations of the method's terms (2026-12-27, beta feedback:
// "one-line explanations for Predetermined, Critical uncertainty, Driving force, Wind tunnel and
// similar terms where they appear"). Written once here and shown through <Term> (term.tsx) or a
// title, so a word reads the same on every page. Rules: one line (about 140 characters at most),
// plain words, no method jargon inside a definition, no author or book names.

export const GLOSSARY = {
  focal_question: "The one question about the future your strategy has to answer.",
  force: "Something that could shape your future and could still go two different ways by your horizon.",
  steep: "Five kinds of force: Social, Technology, Economic, Ecological and Political.",
  poles: "The two opposite outcomes a force could reach by your horizon.",
  event: "Something that happened, or could happen, that pulls a force toward one of its two ends.",
  wildcard: "An unlikely event that would change a lot if it happened.",
  predetermined: "Matters a lot, and you can already tell which way it will go. It holds true in every future.",
  critical_uncertainty: "Matters a lot and could genuinely go either way. Your two axes are chosen from these.",
  monitor_zone: "Smaller in impact, but could go either way. Worth keeping an eye on.",
  background_zone: "Smaller in impact, and predictable. Unlikely to change your plans.",
  axis: "One of the two forces your four futures are built from. Each future takes one end of each.",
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
