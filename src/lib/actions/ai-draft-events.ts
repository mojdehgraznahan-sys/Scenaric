"use server";

// "Suggest events" for one force (onboarding v3, Stage 4) — run automatically when a proposed
// force is confirmed, and from each force card's "✦ Suggest events". Drafts at most two events
// per end of the force into event_proposals, each labelled with its BASIS:
//   - knowledge_base: grounded in one of the force's own Knowledge Base insights (cited by id)
//   - story: grounded in the team's own onboarding answers / story (endings, what's in motion,
//     the actors they named)
//   - source: grounded in one of the project's latest industry research findings, carrying that
//     finding's link (research-context.ts; design/2027-01-01-signals-events-flow, Phase 2)
//   - imagined: a plausible but unexpected development nobody wrote down — a prompt to think
//     wider, with the early sign to watch for. Always labelled, before and after confirmation.
// At most one grounded and one imagined event per end, so imagined events never outnumber
// evidence. No web search here: research comes in as stored findings, and fresh web-cited events
// stay on the per-end "✦ Suggest" button (generateForPole), so confirming a force never fires web
// searches by itself.
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { NotFoundError } from "@/lib/ai/errors";
import { PERSONA_EVIDENCE_DRAFTER } from "@/lib/ai/personas";
import { getOnboardingAnswers } from "./projects";
import { getNarrative } from "./narrative";
import { horizonLabel, horizonYears } from "@/lib/onboarding/config";
import { eventTitleProblem, findNearDuplicate } from "@/lib/event-shape";
import { loadProjectEventTitles } from "@/lib/project-event-titles";
import { loadLatestResearchFindings, researchCitationTitle } from "@/lib/research-context";

const DraftSchema = z.object({
  events: z
    .array(
      z.object({
        side: z.enum(["a", "b"]),
        basis: z.enum(["knowledge_base", "source", "story", "imagined"]),
        title: z.string(),
        body: z.string(),
        from_insight_id: z.string().nullable(),
        from_research_id: z.string().nullable(),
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
  research: [{ id, category, text }] /* recent industry developments found on the web (may be empty) */,
  story: { awake, decision, uncert, given, actors, good, bad, motion, hope } /* the team's own words */,
  existing_event_titles: string[] /* already under THIS force */,
  other_forces: [{ title, pole_a, pole_b }] /* the project's other forces */,
  other_event_titles: string[] /* events already on the project under OTHER forces */ }

Specific to THIS force (the most important rule):
- Each event must show THIS force moving toward that end: reading the title alone, someone should
  be able to tell which of this force's two ends it pulls toward. If it would sit just as well
  under one of other_forces, it isn't specific enough — draft a different one, or none.
- The story is shared by every force. Use it only for what it says about THIS force's variable.
  Never turn the team's general goal (their target, their hoped-for ending), general worry or
  overall situation into an event: those belong to no single force.
- Never repeat or reword anything in existing_event_titles or other_event_titles. An event that
  already exists under another force can be linked to this one on the Signals page; it must not
  be drafted again.

For EACH end (side "a" = toward pole_a, side "b" = toward pole_b) draft up to two events:
1. At most ONE grounded event:
   - basis "knowledge_base" if it extrapolates from one of the insights — set from_insight_id to
     that insight's id; or
   - basis "source" if it extrapolates from one of the research findings that bears on THIS
     force — set from_research_id to that finding's id. The event is what that development
     could lead to within the horizon, not the finding restated; or
   - basis "story" if it extrapolates from the team's own answers (their endings, what's already
     in motion, the actors they named); from_insight_id and from_research_id null.
   If nothing in the input genuinely supports an event toward that end, draft no grounded event
   for it — never pretend.
2. At most ONE "imagined" event: a plausible but unexpected development nobody has written down
   — the kind of thing a team misses because it's outside their usual view. Still concrete and
   specific, never fantasy. from_insight_id and from_research_id null. Set wildcard:true only if it would break the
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

Output: { events: [{ side, basis, title, body, from_insight_id, from_research_id, window_label,
  likelihood, impact,
  precursor, wildcard, rationale }] }`;

export interface DraftEventsResult {
  created: number;
}

// Who the drafted events belong to: a real signal, or a suggested one the user hasn't kept yet
// (0080; design/2027-01-01-signals-events-flow Phase 3 drafts events before the review).
interface DraftTarget {
  force: { title: string; body: string; pole_a: string | null; pole_b: string | null };
  insightIds: string[];
  owner: { signalId: string } | { proposalId: string };
  /** The project's other signals and suggested signals, so drafts stay specific to this one. */
  otherForces: { title: string; pole_a: string | null; pole_b: string | null }[];
}

export async function draftEventsForForce(projectId: string, signalId: string): Promise<DraftEventsResult> {
  const supabase = createClient();
  const [signalRes, linkRes, othersRes] = await Promise.all([
    supabase.from("signals").select("id, title, body, pole_a, pole_b").eq("id", signalId).eq("project_id", projectId).single(),
    supabase.from("signal_insight_links").select("insight_id").eq("signal_id", signalId),
    supabase.from("signals").select("title, pole_a, pole_b").eq("project_id", projectId).neq("id", signalId),
  ]);
  if (signalRes.error) throw signalRes.error;
  if (linkRes.error) throw linkRes.error;
  if (othersRes.error) throw othersRes.error;
  const signal = signalRes.data;
  return draftEvents(supabase, projectId, {
    force: { title: signal.title, body: signal.body, pole_a: signal.pole_a, pole_b: signal.pole_b },
    insightIds: linkRes.data.map((l) => l.insight_id),
    owner: { signalId },
    otherForces: othersRes.data,
  });
}

/**
 * Events for a SUGGESTED signal, before the user decides to keep it (0080), so the review shows
 * concrete things that could happen under each answer. Runs once per suggestion:
 * events_drafted_at is stamped even when nothing was found, and a suggestion that already has it,
 * or was kept or removed meanwhile, is left alone.
 */
export async function draftEventsForProposal(projectId: string, proposalId: string): Promise<DraftEventsResult & { draftedAt: string | null }> {
  const supabase = createClient();
  const { data: proposal, error } = await supabase.from("force_proposals").select("*").eq("id", proposalId).eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  if (!proposal) throw new NotFoundError("That suggested signal no longer exists.");
  if (proposal.status !== "proposed" || proposal.kind !== "new_force" || proposal.events_drafted_at) return { created: 0, draftedAt: proposal.events_drafted_at ?? null };

  const [signalsRes, pendingRes] = await Promise.all([
    supabase.from("signals").select("title, pole_a, pole_b").eq("project_id", projectId),
    supabase.from("force_proposals").select("title, pole_a, pole_b").eq("project_id", projectId).eq("status", "proposed").eq("kind", "new_force").neq("id", proposalId),
  ]);
  if (signalsRes.error) throw signalsRes.error;
  if (pendingRes.error) throw pendingRes.error;

  const result = await draftEvents(supabase, projectId, {
    // A suggestion has no body; its one-line rationale says what it's about.
    force: { title: proposal.title, body: proposal.rationale, pole_a: proposal.pole_a, pole_b: proposal.pole_b },
    insightIds: proposal.grounded_insight_ids,
    owner: { proposalId },
    otherForces: [...signalsRes.data, ...pendingRes.data],
  });

  const draftedAt = new Date().toISOString();
  const { error: stampError } = await supabase.from("force_proposals").update({ events_drafted_at: draftedAt }).eq("id", proposalId).eq("project_id", projectId);
  if (stampError) throw stampError;
  return { ...result, draftedAt };
}

async function draftEvents(supabase: ReturnType<typeof createClient>, projectId: string, target: DraftTarget): Promise<DraftEventsResult> {
  const [projectRes, answers, narrative, research, titles] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon").eq("id", projectId).single(),
    getOnboardingAnswers(projectId),
    getNarrative(projectId),
    loadLatestResearchFindings(supabase, projectId).catch((err) => {
      console.error("[draft-events] couldn't read research findings", err);
      return [];
    }),
    // Every event already on the project, this force's and the others' (events and suggestions).
    loadProjectEventTitles(supabase, projectId, target.owner),
  ]);
  if (projectRes.error) throw projectRes.error;
  const project = projectRes.data;

  let insights: { id: string; text: string }[] = [];
  if (target.insightIds.length > 0) {
    const { data, error } = await supabase.from("insights").select("id, text").in("id", target.insightIds);
    if (error) throw error;
    insights = data;
  }

  const existingTitles = Array.from(new Set(titles.thisForce));

  const output = await runStructured({
    step: "events.draft_for_force",
    projectId,
    taskPrompt: DRAFT_EVENTS_TASK_PROMPT,
    input: {
      focal_question: project.refined_focal_question ?? project.focal_question,
      horizon: horizonLabel(project.horizon),
      horizon_end_year: horizonYears(project.horizon).end,
      force: target.force,
      insights,
      research: research.map((f) => ({ id: f.id, category: f.category, text: f.text })),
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
      other_forces: target.otherForces,
      other_event_titles: titles.others,
    },
    schema: DraftSchema,
    effort: "medium",
    maxTokens: 5000,
  });

  // Enforce the mix server-side: per end, at most one grounded and one imagined; grounded
  // knowledge_base drafts must cite one of THIS force's insights; every title must name an
  // occurrence and not repeat (or reword) any event already on the project, under any force.
  const validInsight = new Set(insights.map((i) => i.id));
  const findingById = new Map(research.map((f) => [f.id, f]));
  const taken = [...existingTitles, ...titles.others];
  const slots = new Set<string>();
  const kept = output.events.filter((e) => {
    if (eventTitleProblem(e.title)) return false;
    if (e.basis === "knowledge_base" && !(e.from_insight_id && validInsight.has(e.from_insight_id))) return false;
    if (e.basis === "source" && !(e.from_research_id && findingById.has(e.from_research_id))) return false;
    const slot = `${e.side}:${e.basis === "imagined" ? "imagined" : "grounded"}`;
    if (slots.has(slot)) return false;
    if (findNearDuplicate(e.title, taken)) return false;
    slots.add(slot);
    taken.push(e.title);
    return true;
  });
  if (kept.length === 0) return { created: 0 };

  const owner = "signalId" in target.owner ? { signal_id: target.owner.signalId } : { force_proposal_id: target.owner.proposalId };
  const { error } = await supabase.from("event_proposals").insert(
    kept.map((e) => {
      const finding = e.basis === "source" && e.from_research_id ? findingById.get(e.from_research_id) : undefined;
      return {
        project_id: projectId,
        ...owner,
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
        citation_title: finding ? researchCitationTitle(finding) : null,
        citation_url: finding ? finding.sourceUrl : null,
      };
    })
  );
  if (error) throw error;

  revalidatePath("/signals");
  return { created: kept.length };
}
