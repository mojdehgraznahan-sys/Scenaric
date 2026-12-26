"use server";

// "Suggest events" for one force (onboarding v3, Stage 4) — run automatically when a proposed
// force is confirmed, and from each force card's "✦ Suggest events". Drafts at most two events
// per end of the force into event_proposals, each labelled with its BASIS:
//   - knowledge_base: grounded in one of the force's own Knowledge Base insights (cited by id)
//   - story: grounded in the team's own onboarding answers / story (endings, what's in motion,
//     the actors they named)
//   - imagined: a plausible but unexpected development nobody wrote down — a prompt to think
//     wider, with the early sign to watch for. Always labelled, before and after confirmation.
// At most one grounded and one imagined event per end, so imagined events never outnumber
// evidence. Closed-book: web-cited events ("source") stay on the per-end "✦ Suggest" button
// (generateForPole), so confirming a force never fires web searches by itself.
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_EVIDENCE_DRAFTER } from "@/lib/ai/personas";
import { getOnboardingAnswers } from "./projects";
import { getNarrative } from "./narrative";
import { horizonLabel, horizonYears } from "@/lib/onboarding/config";
import { eventTitleProblem } from "@/lib/event-shape";

const DraftSchema = z.object({
  events: z
    .array(
      z.object({
        side: z.enum(["a", "b"]),
        basis: z.enum(["knowledge_base", "story", "imagined"]),
        title: z.string(),
        body: z.string(),
        from_insight_id: z.string().nullable(),
        window_label: z.string(),
        likelihood: z.enum(["Low", "Medium", "High"]),
        impact: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        precursor: z.string(),
        wildcard: z.boolean(),
        rationale: z.string(),
      })
    )
    .max(6),
});

const DRAFT_EVENTS_TASK_PROMPT = `${PERSONA_EVIDENCE_DRAFTER}

Task: Draft concrete future events for ONE driving force — things the
team would see happen if the force moves toward one end or the other. An event is ONE occurrence:
who does what. Someone reading the news must later be able to say "that happened" or "it hasn't".

Input: { focal_question, horizon, horizon_end_year, force: { title, body, pole_a, pole_b },
  insights: [{ id, text }] /* this force's own Knowledge Base evidence (may be empty) */,
  story: { awake, decision, uncert, given, actors, good, bad, motion, hope } /* the team's own words */,
  existing_event_titles: string[] }

For EACH end (side "a" = toward pole_a, side "b" = toward pole_b) draft up to two events:
1. At most ONE grounded event:
   - basis "knowledge_base" if it extrapolates from one of the insights — set from_insight_id to
     that insight's id; or
   - basis "story" if it extrapolates from the team's own answers (their endings, what's already
     in motion, the actors they named); from_insight_id null.
   If nothing in the input genuinely supports an event toward that end, draft no grounded event
   for it — never pretend.
2. At most ONE "imagined" event: a plausible but unexpected development nobody has written down
   — the kind of thing a team misses because it's outside their usual view. Still concrete and
   specific, never fantasy. from_insight_id null. Set wildcard:true only if it would break the
   whole frame of the decision.

Every event:
- title: actor + action, 18 words or fewer, no hedging words ("may", "could", "might"), not a
  trend, not a restatement of the force or of existing_event_titles.
- body: one or two sentences on what happens.
- window_label: a coarse period within the horizon (e.g. "2028–2029"), never an exact date.
- likelihood Low/Medium/High and impact 1-5 for this event in that window.
- precursor: the early, visible sign to watch for today.
- rationale: one sentence on what it rests on (quote the insight or answer briefly; for imagined,
  why it's worth considering). Never a raw id.
- Never mention a methodology or book.

Output: { events: [{ side, basis, title, body, from_insight_id, window_label, likelihood, impact,
  precursor, wildcard, rationale }] }`;

export interface DraftEventsResult {
  created: number;
}

export async function draftEventsForForce(projectId: string, signalId: string): Promise<DraftEventsResult> {
  const supabase = createClient();

  const [projectRes, signalRes, linkRes, answers, narrative, proposedRes] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon").eq("id", projectId).single(),
    supabase.from("signals").select("id, title, body, pole_a, pole_b").eq("id", signalId).eq("project_id", projectId).single(),
    supabase.from("signal_insight_links").select("insight_id").eq("signal_id", signalId),
    getOnboardingAnswers(projectId),
    getNarrative(projectId),
    supabase.from("event_proposals").select("title").eq("project_id", projectId).eq("signal_id", signalId).eq("status", "proposed"),
  ]);
  if (projectRes.error) throw projectRes.error;
  if (signalRes.error) throw signalRes.error;
  if (linkRes.error) throw linkRes.error;
  if (proposedRes.error) throw proposedRes.error;
  const project = projectRes.data;
  const signal = signalRes.data;

  const insightIds = linkRes.data.map((l) => l.insight_id);
  let insights: { id: string; text: string }[] = [];
  if (insightIds.length > 0) {
    const { data, error } = await supabase.from("insights").select("id, text").in("id", insightIds);
    if (error) throw error;
    insights = data;
  }

  const { data: links, error: eventLinksError } = await supabase.from("event_signal_links").select("event_id").eq("signal_id", signalId);
  if (eventLinksError) throw eventLinksError;
  let existingTitles: string[] = proposedRes.data.map((p) => p.title);
  if (links.length > 0) {
    const { data: evs, error } = await supabase.from("events").select("title").in("id", links.map((l) => l.event_id));
    if (error) throw error;
    existingTitles = [...existingTitles, ...evs.map((e) => e.title)];
  }

  const output = await runStructured({
    step: "events.draft_for_force",
    projectId,
    taskPrompt: DRAFT_EVENTS_TASK_PROMPT,
    input: {
      focal_question: project.refined_focal_question ?? project.focal_question,
      horizon: horizonLabel(project.horizon),
      horizon_end_year: horizonYears(project.horizon).end,
      force: { title: signal.title, body: signal.body, pole_a: signal.pole_a, pole_b: signal.pole_b },
      insights,
      story: {
        awake: answers?.awake ?? null,
        decision: answers?.decision ?? null,
        uncert: answers?.uncert ?? null,
        given: answers?.given ?? null,
        actors: answers?.actors ?? null,
        good: answers?.good ?? null,
        bad: answers?.bad ?? null,
        motion: narrative?.sections.motion ?? null,
        hope: narrative?.sections.hope ?? null,
      },
      existing_event_titles: existingTitles,
    },
    schema: DraftSchema,
    effort: "medium",
    maxTokens: 5000,
  });

  // Enforce the mix server-side: per end, at most one grounded and one imagined; grounded
  // knowledge_base drafts must cite one of THIS force's insights; every title must name an
  // occurrence and not repeat an existing event.
  const validInsight = new Set(insights.map((i) => i.id));
  const seen = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const slots = new Set<string>();
  const kept = output.events.filter((e) => {
    if (eventTitleProblem(e.title)) return false;
    if (e.basis === "knowledge_base" && !(e.from_insight_id && validInsight.has(e.from_insight_id))) return false;
    const slot = `${e.side}:${e.basis === "imagined" ? "imagined" : "grounded"}`;
    if (slots.has(slot)) return false;
    const key = e.title.trim().toLowerCase();
    if (seen.has(key)) return false;
    slots.add(slot);
    seen.add(key);
    return true;
  });
  if (kept.length === 0) return { created: 0 };

  const { error } = await supabase.from("event_proposals").insert(
    kept.map((e) => ({
      project_id: projectId,
      signal_id: signalId,
      side: e.side,
      title: e.title.trim(),
      body: e.body,
      window_label: e.window_label,
      likelihood: e.likelihood,
      impact: e.impact,
      precursor: e.precursor,
      insight_id: e.basis === "knowledge_base" ? e.from_insight_id : null,
      wildcard: e.wildcard,
      event_status: "possible" as const,
      basis: e.basis,
      rationale: e.rationale,
    }))
  );
  if (error) throw error;

  revalidatePath("/signals");
  return { created: kept.length };
}
