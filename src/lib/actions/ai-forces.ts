"use server";

// Signals Library v2 (design/handoff/2026-09-28) — the three AI calls behind the redesigned
// page's inline force-matching, "Group into forces", and per-pole "✦ Suggest". Two are
// closed-book (suggestForceForEvent, groupInboxIntoForces — reason only over the project's own
// signals/events, same discipline as ai-signals-rank.ts's critical-uncertainties prompt);
// generateForPole is research-mode allowed (Steps 2/3-style, see client.ts's
// RESEARCH_MODE_ALLOWED_STEPS) but — unlike last session's reverted generateEventsForSignal —
// only ever drafts into event_proposals, never writing a real event until the user confirms.
import { revalidatePath } from "next/cache";
import { findNearDuplicate } from "@/lib/event-shape";
import { loadProjectEventTitles } from "@/lib/project-event-titles";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { runStructured } from "@/lib/ai/client";
import { AIWebSearchError, NotFoundError, ValidationError } from "@/lib/ai/errors";
import { createClient } from "@/lib/supabase/server";
import { arePolesWeak } from "@/lib/poles";
import { FORCE_FRAMING_RULES } from "./force-writing-rules";
import { PERSONA_MACRO_SCOUT, PERSONA_EVIDENCE_DRAFTER } from "@/lib/ai/personas";
import { createSignal } from "./signals";
import { scoreOneSignal } from "./ai-signals";
import { createEvent, linkEvent } from "./events";
import { draftEventsForForce } from "./ai-draft-events";
import { eventSourceText } from "@/lib/event-shape";
import type { Database } from "@/lib/supabase/types";

export type ForceProposalRow = Database["public"]["Tables"]["force_proposals"]["Row"];
export type EventProposalRow = Database["public"]["Tables"]["event_proposals"]["Row"];

const STEEP = ["Social", "Technology", "Economic", "Ecological", "Political"] as const;

async function getProjectFocalQuestion(projectId: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single();
  if (error) throw error;
  return data.refined_focal_question ?? data.focal_question;
}

/* ─────────────────────────── suggestForceForEvent (closed-book) ─────────────────────────── */

const SuggestForceSchema = z.object({
  match: z.boolean(),
  signal_id: z.string().nullable(),
  side: z.enum(["a", "b"]).nullable(),
  rationale: z.string().nullable(),
});

const SUGGEST_FORCE_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Given a draft event headline, decide whether it pulls on
one of this project's existing forces (signals) — and if so, toward which of that force's two
named poles.

Input: { focal_question: string, title: string, body: string,
         signals: [{ id, title, body, category, pole_a, pole_b }] }

Rules:
- Only match if the event genuinely bears on the SAME underlying uncertainty a signal already
  represents — do not force a match onto a semantically unrelated signal just because it shares
  a topic word.
- If it matches, \`side\` is "a" when the event pulls toward that signal's pole_a, or "b" when it
  pulls toward pole_b — pick whichever pole the event's own content moves toward.
- \`rationale\` is one short clause naming the shared thread, written to read naturally right
  after "Suggested: <force title>, toward <pole>. ..." — do not restate the force/pole names in
  it, they're already shown.
- If nothing in signals is a genuine match, set match:false and leave signal_id/side/rationale
  null — never force a weak match onto the closest-sounding signal.

Output schema:
{ match: boolean, signal_id: string | null, side: "a"|"b" | null, rationale: string | null }`;

export interface SuggestForceResult {
  signalId: string;
  side: "a" | "b";
  rationale: string;
}

export async function suggestForceForEvent(projectId: string, input: { title: string; body: string }): Promise<SuggestForceResult | null> {
  const supabase = createClient();
  const focalQuestion = await getProjectFocalQuestion(projectId);

  const { data: signals, error: signalsError } = await supabase
    .from("signals")
    .select("id, title, body, category, pole_a, pole_b")
    .eq("project_id", projectId);
  if (signalsError) throw signalsError;
  if (signals.length === 0) return null;

  const output = await runStructured({
    step: "signals.suggest_force_for_event",
    projectId,
    taskPrompt: SUGGEST_FORCE_TASK_PROMPT,
    input: {
      focal_question: focalQuestion,
      title: input.title,
      body: input.body,
      signals: signals.map((s) => ({ id: s.id, title: s.title, body: s.body, category: s.category, pole_a: s.pole_a, pole_b: s.pole_b })),
    },
    schema: SuggestForceSchema,
    effort: "low",
  });

  if (!output.match || !output.signal_id || !output.side) return null;
  return { signalId: output.signal_id, side: output.side, rationale: output.rationale ?? "" };
}

/* ─────────────────── draftForceFromEvent + createForceForEvent (per-event inbox) ─────────────────── */
// "New force from this event" on the Signals inbox: one small closed-book call that drafts a
// force for a single event the existing forces don't cover, which the user edits in the Add
// force modal before anything is saved. Saving goes through createForceForEvent, which creates
// the force and links the event in one request, so an event never ends up without its force.

const DraftForceSchema = z.object({
  title: z.string(),
  category: z.enum(STEEP),
  pole_a: z.string(),
  pole_b: z.string(),
  side: z.enum(["a", "b"]),
  body: z.string(),
});

const DRAFT_FORCE_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: The given event isn't tied to any of this project's forces yet. Draft the ONE driving
force it is evidence of: a forward-looking variable that matters to the focal question and could
still go two ways by the horizon. The team will edit it before saving.

Input: { focal_question: string, event: { title, body, category },
         existing_forces: string[] /* titles already in the project */ }

${FORCE_FRAMING_RULES}

Rules:
- Zoom out from the event to the uncertainty behind it; the event is one piece of evidence.
- Never duplicate an existing force (compare meaning, not wording).
- \`side\` is "a" when this event pulls toward pole_a, "b" when toward pole_b.
- Never mention a methodology or book.

Output: { title, category, pole_a, pole_b, side, body }`;

export interface ForceDraft {
  title: string;
  category: (typeof STEEP)[number];
  poleA: string;
  poleB: string;
  side: "a" | "b";
  body: string;
}

export async function draftForceFromEvent(projectId: string, eventId: string): Promise<ForceDraft> {
  const supabase = createClient();
  const focalQuestion = await getProjectFocalQuestion(projectId);
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("title, description, category")
    .eq("project_id", projectId)
    .eq("id", eventId)
    .single();
  if (eventError) throw eventError;
  const { data: signals, error: signalsError } = await supabase.from("signals").select("title").eq("project_id", projectId);
  if (signalsError) throw signalsError;

  const runOnce = () =>
    runStructured({
      step: "signals.draft_force_from_event",
      projectId,
      taskPrompt: DRAFT_FORCE_TASK_PROMPT,
      input: {
        focal_question: focalQuestion,
        event: { title: event.title, body: event.description ?? "", category: event.category },
        existing_forces: signals.map((s) => s.title),
      },
      schema: DraftForceSchema,
      effort: "low",
    });
  let out = await runOnce();
  // One retry on a weak pole pair; the user edits whatever comes back anyway.
  if (arePolesWeak(out.title, [out.pole_a, out.pole_b])) out = await runOnce();
  return { title: out.title, category: out.category, poleA: out.pole_a, poleB: out.pole_b, side: out.side, body: out.body };
}

export async function createForceForEvent(input: {
  projectId: string;
  eventId: string;
  side: "a" | "b";
  title: string;
  category: (typeof STEEP)[number];
  poleA: string;
  poleB: string;
  body: string;
}): Promise<{ signalId: string }> {
  const signal = await createSignal({
    projectId: input.projectId,
    category: input.category,
    source: "Manual",
    title: input.title,
    poleA: input.poleA,
    poleB: input.poleB,
    body: input.body || undefined,
  });
  await linkEvent({ projectId: input.projectId, eventId: input.eventId, signalId: signal.id, side: input.side });
  revalidatePath("/signals");
  return { signalId: signal.id };
}

/* ─────────────────────────── groupInboxIntoForces (closed-book) ─────────────────────────── */

const GroupNewForceSchema = z.object({
  title: z.string(),
  category: z.enum(STEEP),
  pole_a: z.string(),
  pole_b: z.string(),
  member_event_ids_side_a: z.array(z.string()),
  member_event_ids_side_b: z.array(z.string()),
  rationale: z.string(),
});
const GroupAttachSchema = z.object({
  event_id: z.string(),
  signal_id: z.string(),
  side: z.enum(["a", "b"]),
  rationale: z.string(),
});
const GroupInboxSchema = z.object({
  new_forces: z.array(GroupNewForceSchema).max(5),
  attach: z.array(GroupAttachSchema).max(20),
  leftover_event_ids: z.array(z.string()),
});

const GROUP_INBOX_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: The given events have no force yet ("Inbox"). For each,
decide whether it should attach to an EXISTING force (and which pole it pulls toward), or
whether it's evidence of a genuinely NEW force this project hasn't captured — in which case
cluster it with any other inbox events describing the same underlying force.

Input: { focal_question: string,
         events: [{ id, title, body, category }],
         existing_signals: [{ id, title, body, category, pole_a, pole_b }] }

Rules:
- Prefer attaching to an existing signal when the event genuinely bears on the same underlying
  uncertainty — do not invent a new force when an existing one already covers it.
- Only propose a new force when at least one inbox event doesn't fit any existing signal. A new
  force needs a title, STEEP category, and two named poles (pole_a/pole_b) that this event (and
  any others clustered with it) plausibly pulls between — name both poles even if every member
  event currently pulls toward just one of them. A force is a variable; its two poles are
  opposite END STATES of that variable, each a short (2-5 word) outcome a strategist could
  picture by the horizon — never "Doesn't happen", "Happens", "Low"/"High", "Yes"/"No", the force
  title itself, or a bare negation of the other pole.
  Bad: ["Doesn't happen", "US dependent on Chinese power-electronics components"]
  Good: ["US supply diversifies", "Dependence on China deepens"]
- Cluster multiple inbox events into ONE new force only when they describe the same underlying
  uncertainty, not merely the same topic area — a new force with a single member event is fine
  and expected, don't force a merge to make clusters look bigger.
- \`member_event_ids_side_a\`/\`member_event_ids_side_b\` split a new force's member event ids by
  which pole each one pulls toward.
- Every event id you were given must end up in exactly one place: an existing-signal attach, a
  new-force member list, or leftover_event_ids (if it genuinely doesn't fit anywhere yet — never
  force a placement to avoid a leftover).
- \`rationale\` in both new_forces and attach is 1-2 sentences, plain and specific — never a vibe.

Output schema:
{ new_forces: [{ title, category, pole_a, pole_b, member_event_ids_side_a: string[],
                  member_event_ids_side_b: string[], rationale }],
  attach: [{ event_id, signal_id, side: "a"|"b", rationale }],
  leftover_event_ids: string[] }`;

export interface GroupInboxResult {
  batchId: string;
  proposals: ForceProposalRow[];
  leftoverEventIds: string[];
}

export async function groupInboxIntoForces(projectId: string, eventIds: string[]): Promise<GroupInboxResult> {
  const supabase = createClient();
  const focalQuestion = await getProjectFocalQuestion(projectId);

  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id, title, description, category")
    .eq("project_id", projectId)
    .in("id", eventIds);
  if (eventsError) throw eventsError;

  const { data: signals, error: signalsError } = await supabase
    .from("signals")
    .select("id, title, body, category, pole_a, pole_b")
    .eq("project_id", projectId);
  if (signalsError) throw signalsError;

  const runOnce = () =>
    runStructured({
      step: "signals.group_inbox",
      projectId,
      taskPrompt: GROUP_INBOX_TASK_PROMPT,
      input: {
        focal_question: focalQuestion,
        events: events.map((e) => ({ id: e.id, title: e.title, body: e.description ?? "", category: e.category })),
        existing_signals: signals.map((s) => ({ id: s.id, title: s.title, body: s.body, category: s.category, pole_a: s.pole_a, pole_b: s.pole_b })),
      },
      schema: GroupInboxSchema,
      effort: "medium",
      maxTokens: 6000,
    });

  let output = await runOnce();
  // One retry on any weak new-force pole pair. Whatever's still weak after that is inserted
  // anyway — confirmForceProposal's createSignal call (signals.ts) flags poles_need_review
  // itself as a backstop, same as every other path into the signals table, so a stubborn weak
  // pair never gets silently dropped (which would just orphan its member events instead).
  if (output.new_forces.some((f) => arePolesWeak(f.title, [f.pole_a, f.pole_b]))) {
    output = await runOnce();
  }

  const batchId = crypto.randomUUID();
  const rows: Database["public"]["Tables"]["force_proposals"]["Insert"][] = [
    ...output.new_forces.map((f) => ({
      project_id: projectId,
      kind: "new_force" as const,
      title: f.title,
      category: f.category,
      pole_a: f.pole_a,
      pole_b: f.pole_b,
      member_links: [
        ...f.member_event_ids_side_a.map((event_id) => ({ event_id, side: "a" as const })),
        ...f.member_event_ids_side_b.map((event_id) => ({ event_id, side: "b" as const })),
      ],
      rationale: f.rationale,
      batch_id: batchId,
    })),
    ...output.attach.map((a) => ({
      project_id: projectId,
      kind: "attach" as const,
      title: events.find((e) => e.id === a.event_id)?.title ?? "",
      event_id: a.event_id,
      target_signal_id: a.signal_id,
      target_side: a.side,
      rationale: a.rationale,
      batch_id: batchId,
    })),
  ];

  if (rows.length === 0) {
    return { batchId, proposals: [], leftoverEventIds: output.leftover_event_ids };
  }

  const { data: inserted, error: insertError } = await supabase.from("force_proposals").insert(rows).select();
  if (insertError) throw insertError;

  revalidatePath("/signals");
  return { batchId, proposals: inserted, leftoverEventIds: output.leftover_event_ids };
}

export async function listForceProposals(projectId: string): Promise<ForceProposalRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("force_proposals")
    .select("*")
    .eq("project_id", projectId)
    .eq("status", "proposed")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function getOwnForceProposal(projectId: string, id: string): Promise<ForceProposalRow> {
  const supabase = createClient();
  const { data, error } = await supabase.from("force_proposals").select("*").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError(`Force proposal ${id} could not be found in project ${projectId}.`);
  return data;
}

export interface ConfirmForceProposalResult {
  proposal: ForceProposalRow;
  createdSignalId: string | null;
}

// Idempotent re-click, same shape as confirmResearchSuggestion — awaits scoring for a new_force
// proposal so the resulting signal is never left sitting unscored.
export async function confirmForceProposal(projectId: string, id: string): Promise<ConfirmForceProposalResult> {
  const supabase = createClient();
  const proposal = await getOwnForceProposal(projectId, id);
  if (proposal.status === "confirmed") return { proposal, createdSignalId: proposal.created_signal_id };

  if (proposal.kind === "new_force") return keepNewForce(projectId, proposal);

  if (!proposal.event_id || !proposal.target_signal_id || !proposal.target_side) {
    throw new Error(`Attach proposal ${id} is missing its event/target fields.`);
  }
  await linkEvent({ projectId, eventId: proposal.event_id, signalId: proposal.target_signal_id, side: proposal.target_side });
  const { data: updated, error } = await supabase.from("force_proposals").update({ status: "confirmed" }).eq("id", id).select().single();
  if (error) throw error;
  revalidatePath("/signals");
  return { proposal: updated, createdSignalId: null };
}

// A suggested signal becomes a real one: the signal, its score, any inbox events it grouped and
// — once its events were drafted before the review (0080) — those events, minus any the user
// removed. A suggestion whose events weren't drafted yet gets them drafted now, as suggestions
// on its card (the older flow).
async function keepNewForce(projectId: string, proposal: ForceProposalRow): Promise<ConfirmForceProposalResult> {
  const supabase = createClient();
  // Where the proposal came from: `source` (0060) when set — suggestForces' story /
  // knowledge_base / research / wider_view — else the older rule: grounded insights mean the
  // Knowledge Base (deriveForcesFromInsights), none means "Group into forces" from the inbox.
  const origin = proposal.source ?? (proposal.grounded_insight_ids.length > 0 ? "knowledge_base" : "inbox");
  const SIGNAL_SOURCE: Record<typeof origin, { source: string; origin: "insight" | "user" | "ai" }> = {
    knowledge_base: { source: "Knowledge Base", origin: "insight" },
    story: { source: "Your onboarding story", origin: "user" },
    wider_view: { source: "AI wider view: not from your answers or sources", origin: "ai" },
    research: { source: proposal.citation_title ? `Industry research: ${proposal.citation_title}` : "Industry research", origin: "ai" },
    inbox: { source: "Grouped from inbox", origin: "ai" },
  };
  const signal = await createSignal({
    projectId,
    category: proposal.category ?? "Social",
    source: SIGNAL_SOURCE[origin].source,
    title: proposal.title,
    question: proposal.question ?? null,
    poleA: proposal.pole_a ?? "Doesn't happen",
    poleB: proposal.pole_b ?? proposal.title,
    origin: SIGNAL_SOURCE[origin].origin,
    groundedInsightIds: proposal.grounded_insight_ids,
  });
  // Best-effort: the signal already exists, so a scoring failure mustn't leave the suggestion
  // open (keeping it again would make a duplicate). "Place on matrix" scores an unscored signal.
  try {
    await scoreOneSignal(projectId, signal.id);
  } catch (err) {
    console.error("[forces] couldn't score a kept signal", signal.id, err);
  }
  for (const link of proposal.member_links) {
    await linkEvent({ projectId, eventId: link.event_id, signalId: signal.id, side: link.side });
  }

  if (proposal.events_drafted_at) {
    // Its events were on the review card: move the ones still there onto the new signal and add
    // them. (Removed ones were dismissed when the user removed them.)
    const { data: moved, error: moveError } = await supabase
      .from("event_proposals")
      .update({ signal_id: signal.id })
      .eq("project_id", projectId)
      .eq("force_proposal_id", proposal.id)
      .eq("status", "proposed")
      .select("id");
    if (moveError) throw moveError;
    for (const ev of moved) {
      try {
        await confirmEventProposal(projectId, ev.id);
      } catch (err) {
        // Left as a suggestion on the signal's card, where it can still be added.
        console.error("[forces] couldn't add a kept event", ev.id, err);
      }
    }
  } else {
    // Every kept signal gets suggested events (onboarding v3, Stage 4). Best-effort: a draft
    // failure shouldn't block keeping the signal.
    try {
      await draftEventsForForce(projectId, signal.id);
    } catch (err) {
      console.error("[forces] failed to draft events for confirmed force", signal.id, err);
    }
  }

  const { data: updated, error } = await supabase
    .from("force_proposals")
    .update({ status: "confirmed", created_signal_id: signal.id })
    .eq("id", proposal.id)
    .select()
    .single();
  if (error) throw error;
  revalidatePath("/signals");
  return { proposal: updated, createdSignalId: signal.id };
}

export type KeepSuggestedSignalsResult = { ok: true; kept: number; failed: number } | { ok: false; error: string };

/**
 * "Keep" / "Keep all" on the review (design/2027-01-01-signals-events-flow Phase 3): each
 * suggested signal becomes a real one, with its events. Runs a few at a time, since each is
 * scored by the AI. Some may fail while others succeed; the caller reloads and shows what's left.
 */
export async function keepSuggestedSignals(projectId: string, ids: string[]): Promise<KeepSuggestedSignalsResult> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase.from("force_proposals").select("*").eq("project_id", projectId).in("id", ids);
    if (error) throw error;
    const waiting = data.filter((p) => p.status === "proposed" && p.kind === "new_force");
    let kept = 0;
    let failed = 0;
    const queue = [...waiting];
    const worker = async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        try {
          await keepNewForce(projectId, p);
          kept++;
        } catch (err) {
          console.error("[forces] couldn't keep suggested signal", p.id, err);
          failed++;
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (kept === 0 && failed > 0) return { ok: false, error: "Couldn't keep those signals. Try again." };
    return { ok: true, kept, failed };
  } catch (err) {
    console.error("[forces] keep suggested signals failed", err);
    return { ok: false, error: "Couldn't keep those signals. Try again." };
  }
}

export async function dismissForceProposal(projectId: string, id: string): Promise<void> {
  const supabase = createClient();
  await getOwnForceProposal(projectId, id);
  const { error } = await supabase.from("force_proposals").update({ status: "dismissed" }).eq("id", id).eq("project_id", projectId);
  if (error) throw error;
  // Its drafted events go with it (0080). Best-effort: before that migration there are none.
  const { error: eventsError } = await supabase
    .from("event_proposals")
    .update({ status: "dismissed" })
    .eq("project_id", projectId)
    .eq("force_proposal_id", id)
    .eq("status", "proposed");
  if (eventsError) console.error("[forces] couldn't dismiss a removed suggestion's events", eventsError.message);
  revalidatePath("/signals");
}

/* ─────────────────────────── generateForPole (research-mode allowed) ─────────────────────────── */

const GenerateForPoleSchema = z.object({
  sufficient_evidence: z.boolean(),
  gap: z.string().nullable(),
  drafts: z
    .array(
      z.object({
        title: z.string(),
        body: z.string(),
        window_label: z.string(),
        likelihood: z.enum(["Low", "Medium", "High"]),
        impact: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        precursor: z.string(),
        citation_title: z.string(),
        citation_url: z.string(),
      })
    )
    .max(3),
});

const GENERATE_FOR_POLE_TASK_PROMPT = `${PERSONA_EVIDENCE_DRAFTER}

Task: Draft plausible future events that would pull ONE
named force toward ONE of its two poles — grounded in real current news, geopolitics,
supply-chain, technology, or discovery trends, never fabricated wholesale.

Input: { focal_question: string, signal: { title, body, category, pole_a, pole_b },
         target_pole: string, existing_event_titles: string[],
         sibling_forces: [{title, pole_a, pole_b, category, quadrant}] /* the rest of this
         project's force landscape — context only, so you don't draft an event that actually
         belongs to a different force's territory. A "predetermined"/"critical" quadrant hints
         at which forces matter most to the decision, but never invent an event for a sibling
         force — every draft must still pull on signal/target_pole alone */,
         other_event_titles: string[] /* events already on the project under OTHER forces */ }

Rules:
- Every draft must be reasoned from a REAL, current, cited trend found via web_search — the
  future event itself is necessarily speculative, but the trend it's extrapolated from is real.
- Each draft must specifically move the force toward target_pole, not the other pole.
- \`window_label\` is a coarse future period (e.g. "Q3 2027", "2028-2029") — never a made-up
  exact date.
- \`likelihood\` is Low/Medium/High for this specific event happening in that window.
- \`precursor\` names the specific, present-day-visible early sign to watch for.
- \`impact\` is 1-5: how much this event would reshape the focal decision if it occurred.
- citation_title/citation_url must be the real title/URL found via web_search — never invented.
- Skip anything semantically the same as an existing_event_titles or other_event_titles entry.
  An event that already exists under another force can be linked to this one on the Signals
  page; never draft it again, reworded or not.
- If web_search turns up nothing genuinely real and relevant, return sufficient_evidence:false
  and a gap explaining why — never pad with a weak or generic draft to look complete.
- Cap at 3 drafts per call.

Output schema:
{ sufficient_evidence: boolean, gap: string | null,
  drafts: [{ title, body, window_label, likelihood: "Low"|"Medium"|"High", impact: 1-5,
             precursor, citation_title, citation_url }] }`;

export interface GenerateForPoleResult {
  sufficientEvidence: boolean;
  gap: string | null;
  proposals: EventProposalRow[];
}

export async function generateForPole(projectId: string, signalId: string, side: "a" | "b"): Promise<GenerateForPoleResult> {
  const supabase = createClient();
  const focalQuestion = await getProjectFocalQuestion(projectId);

  const { data: signal, error: signalError } = await supabase
    .from("signals")
    .select("id, title, body, category, pole_a, pole_b")
    .eq("id", signalId)
    .eq("project_id", projectId)
    .single();
  if (signalError) throw signalError;

  // Every event already on the project — this force's and the others' (events and suggestions
  // waiting for review) — so a draft is never a repeat of one under another force.
  const titles = await loadProjectEventTitles(supabase, projectId, signalId);
  const existingEventTitles = titles.thisForce;

  const targetPole = side === "a" ? signal.pole_a ?? "Doesn't happen" : signal.pole_b ?? signal.title;

  // Context only — the rest of this project's force landscape, so drafts aren't written in
  // total isolation from forces the model would otherwise never see (unlike KB-driven signal
  // generation one level up, which is already project-wide).
  const { data: siblingSignals, error: siblingSignalsError } = await supabase
    .from("signals")
    .select("id, title, pole_a, pole_b, category")
    .eq("project_id", projectId)
    .neq("id", signalId);
  if (siblingSignalsError) throw siblingSignalsError;
  const { data: siblingPlacements, error: siblingPlacementsError } = await supabase.from("matrix_placements_v").select("signal_id, quadrant").eq("project_id", projectId);
  if (siblingPlacementsError) throw siblingPlacementsError;
  const quadrantBySignalId = new Map(siblingPlacements.map((p) => [p.signal_id, p.quadrant]));
  const siblingForces = siblingSignals.map((s) => ({ title: s.title, pole_a: s.pole_a, pole_b: s.pole_b, category: s.category, quadrant: quadrantBySignalId.get(s.id) ?? null }));

  let output: z.infer<typeof GenerateForPoleSchema>;
  try {
    output = await runStructured({
      step: "events.generate_for_pole",
      projectId,
      taskPrompt: GENERATE_FOR_POLE_TASK_PROMPT,
      input: {
        focal_question: focalQuestion,
        signal: { title: signal.title, body: signal.body, category: signal.category, pole_a: signal.pole_a, pole_b: signal.pole_b },
        target_pole: targetPole,
        existing_event_titles: existingEventTitles,
        sibling_forces: siblingForces,
        other_event_titles: titles.others,
      },
      schema: GenerateForPoleSchema,
      effort: "medium",
      webSearch: { maxUses: 5 },
      maxTokens: 6000,
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) throw new AIWebSearchError(err);
    throw err;
  }

  if (!output.sufficient_evidence || output.drafts.length === 0) {
    return { sufficientEvidence: false, gap: output.gap, proposals: [] };
  }

  // Backstop for the prompt rule: drop near-copies of any event already on the project (or of
  // each other). This used to insert whatever came back.
  const taken = [...titles.thisForce, ...titles.others];
  const drafts = output.drafts.filter((d) => {
    if (findNearDuplicate(d.title, taken)) return false;
    taken.push(d.title);
    return true;
  });
  if (drafts.length === 0) {
    return { sufficientEvidence: false, gap: "Everything found is already on your Signals page, under this signal or another one.", proposals: [] };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("event_proposals")
    .insert(
      drafts.map((d) => ({
        project_id: projectId,
        signal_id: signalId,
        side,
        title: d.title,
        body: d.body,
        window_label: d.window_label,
        likelihood: d.likelihood,
        impact: d.impact,
        precursor: d.precursor,
        citation_title: d.citation_title,
        citation_url: d.citation_url,
        basis: "source" as const,
      }))
    )
    .select();
  if (insertError) throw insertError;

  return { sufficientEvidence: true, gap: null, proposals: inserted };
}

export async function listEventProposals(projectId: string): Promise<EventProposalRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("event_proposals")
    .select("*")
    .eq("project_id", projectId)
    .eq("status", "proposed")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function getOwnEventProposal(projectId: string, id: string): Promise<EventProposalRow> {
  const supabase = createClient();
  const { data, error } = await supabase.from("event_proposals").select("*").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError(`Event proposal ${id} could not be found in project ${projectId}.`);
  return data;
}

export interface ConfirmEventProposalResult {
  proposal: EventProposalRow;
  createdEventId: string;
}

export async function confirmEventProposal(projectId: string, id: string): Promise<ConfirmEventProposalResult> {
  const supabase = createClient();
  const proposal = await getOwnEventProposal(projectId, id);
  if (proposal.status === "added" && proposal.created_event_id) {
    return { proposal, createdEventId: proposal.created_event_id };
  }

  // An event suggested under a suggested signal (0080) becomes real only with its signal:
  // keepSuggestedSignals moves it onto the new signal first.
  const signalId = proposal.signal_id;
  if (!signalId) throw new ValidationError("Keep the suggested signal first. Its events come with it.");
  const { data: signal, error: signalError } = await supabase.from("signals").select("category").eq("id", signalId).single();
  if (signalError) throw signalError;

  const event =
    proposal.event_status === "observed"
      ? await createEvent({
          projectId,
          title: proposal.title,
          description: proposal.body ?? undefined,
          category: signal.category,
          status: "observed",
          occurredOn: proposal.occurred_on,
          precursor: proposal.precursor,
          source: eventSourceText(proposal.basis, { title: proposal.citation_title, url: proposal.citation_url }),
          createdVia: "insight",
          insightId: proposal.insight_id,
          links: [{ signalId, side: proposal.side }],
        })
      : await createEvent({
          projectId,
          title: proposal.title,
          description: proposal.body ?? undefined,
          category: signal.category,
          status: "possible",
          isWildcard: proposal.wildcard,
          windowLabel: proposal.window_label,
          likelihood: proposal.likelihood,
          impact: proposal.impact,
          precursor: proposal.precursor,
          // Keeps the basis visible after confirmation — an imagined event stays imagined.
          source: eventSourceText(proposal.basis, { title: proposal.citation_title, url: proposal.citation_url }),
          createdVia: proposal.insight_id ? "insight" : "ai",
          insightId: proposal.insight_id,
          links: [{ signalId, side: proposal.side }],
        });

  const { data: updated, error } = await supabase
    .from("event_proposals")
    .update({ status: "added", created_event_id: event.id })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  revalidatePath("/signals");
  return { proposal: updated, createdEventId: event.id };
}

export async function dismissEventProposal(projectId: string, id: string): Promise<void> {
  const supabase = createClient();
  await getOwnEventProposal(projectId, id);
  const { error } = await supabase.from("event_proposals").update({ status: "dismissed" }).eq("id", id).eq("project_id", projectId);
  if (error) throw error;
}
