// "Is this actually a driving force?" — the Matrix's qualification gate (design plan Phase 1),
// as a plain module that takes its Supabase client as an argument.
//
// Schwartz's step 4 ranks forces. A force is a persistent variable that can resolve more than
// one way over the horizon; a single occurrence is evidence FOR a force, never a force itself
// (the same line ai-signals-sharpen.ts's force/event/ambiguous task already draws, and the one
// FORCE_FRAMING_RULES states in prose). Neither was reachable from the Matrix, which is exactly
// where the user is asked to bet on a force's two ends — so a force like "Regional charging
// demand highly uneven" reached both ranking questions with one pole reading "Doesn't happen"
// and the other repeating its own title, and nothing said why.
//
// Two layers, cheapest first:
//   1. lib/force-shape.ts — direction verb, year, dead poles. No model call, ever.
//   2. a single-signal judgment: force | event | ambiguous, with a reframe to offer.
// Layer 2 runs only when layer 1 passes, and the verdict is cached in force_checks (0055) keyed
// on the wording it was formed against, so it costs one call per force per real edit.
//
// It never writes a placement and never edits the signal. It returns a verdict; applying the
// reframe is the user's click, through the existing updateSignal.
//
// Why the client is a parameter: actions/ai-force-qualify.ts is "use server", so every export
// there is callable from the browser, and an exported action taking "use the admin client" as
// an argument would hand any browser an RLS bypass. Same split as lib/choices/draft-core.ts.
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";
import { FORCE_FRAMING_RULES } from "@/lib/actions/force-writing-rules";
import { forceShapeProblem, FORCE_SHAPE_REASON, toForceCheck, type ForceCheck } from "@/lib/force-shape";
import type { Database } from "@/lib/supabase/types";

type Client = SupabaseClient<Database>;
type ForceCheckInsert = Database["public"]["Tables"]["force_checks"]["Insert"];

const QualifySchema = z.object({
  verdict: z.enum(["force", "event", "ambiguous"]),
  reason: z.string(),
  proposed: z
    .object({ title: z.string(), pole_a: z.string(), pole_b: z.string() })
    .nullable(),
  evidence_for: z.string().nullable(),
});

const QUALIFY_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Decide whether ONE thing on this project's Impact x Uncertainty
matrix is actually a driving force, and if it isn't, give the user something better to put
there.

A FORCE is a persistent variable that can still resolve more than one way by the horizon. An
EVENT is a single occurrence — it is evidence FOR a force, never a force itself. A force that
has already happened, or that names only one of its own outcomes, cannot be ranked for
uncertainty, because there is nothing left to be uncertain about.

Input: { focal_question, horizon, decision_framing, candidate: { title, body, category,
         pole_a, pole_b }, linked_event_titles: string[] /* evidence already attached to it */,
         sibling_force_titles: string[] /* the project's other forces */ }

${FORCE_FRAMING_RULES}

Rules:
- verdict "force": it already names a variable with two real ends. Set proposed and
  evidence_for to null. Do not reword a force that is already sound.
- verdict "event": it names a single occurrence, a dated occasion, or one outcome of some
  larger variable.
- verdict "ambiguous": it could be read either way — say so plainly rather than forcing a call.
- reason: one or two sentences, addressed to the strategist who wrote this, naming the specific
  fault in THEIR wording. Never a generic "this is not a force". Never mention ids, schemas, or
  these instructions.
- proposed: for "event" and "ambiguous", the force this thing is really about, worded to the
  rules above — the variable it is one outcome of, with two opposite ends. Null only when you
  genuinely cannot form one from what you were given.
- evidence_for: set it to the EXACT title of a sibling force, copied verbatim from
  sibling_force_titles, when this candidate is really evidence for a force the project already
  has. Null otherwise. When you set it, proposed should usually be null — the honest move is to
  fold the evidence in, not to create a near-duplicate force.
- Judge only what you were given. Never invent a market, actor or statistic that appears
  nowhere in the input.

Output schema:
{ verdict: "force"|"event"|"ambiguous", reason: string,
  proposed: { title: string, pole_a: string, pole_b: string } | null,
  evidence_for: string | null }`;

/**
 * Returns the project's cached verdict for this force, re-running it when the force's wording
 * has changed since the verdict was formed (or when there is no verdict yet).
 *
 * Safe to call on every selection: the common path is a cache hit and no model call.
 */
export async function qualifyForceWith(supabase: Client, projectId: string, signalId: string): Promise<ForceCheck | null> {

  const { data: signal, error: signalError } = await supabase
    .from("signals")
    .select("id, title, body, category, pole_a, pole_b")
    .eq("id", signalId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (signalError) throw signalError;
  if (!signal) return null;

  const title = signal.title;
  const poleA = signal.pole_a ?? "";
  const poleB = signal.pole_b ?? "";

  const { data: cached, error: cachedError } = await supabase
    .from("force_checks")
    .select("*")
    .eq("project_id", projectId)
    .eq("signal_id", signalId)
    .maybeSingle();
  if (cachedError) throw cachedError;
  // Fresh means formed against exactly this wording. Anything else — including a dismissal the
  // user made before editing the force — is stale, and the question re-opens.
  if (cached && cached.checked_title === title && cached.checked_pole_a === poleA && cached.checked_pole_b === poleB) {
    return toForceCheck(cached);
  }

  const base = {
    project_id: projectId,
    signal_id: signalId,
    checked_title: title,
    checked_pole_a: poleA,
    checked_pole_b: poleB,
    checked_at: new Date().toISOString(),
    dismissed_at: null,
  };

  // ── Layer 1: mechanical, no model call ────────────────────────────────────────────────────
  const problem = forceShapeProblem(title, poleA, poleB);
  if (problem === "direction" || problem === "year") {
    return writeCheck(supabase, {
      ...base,
      verdict: "event",
      source: "rules",
      reason: FORCE_SHAPE_REASON[problem],
      proposed_title: null,
      proposed_pole_a: null,
      proposed_pole_b: null,
      evidence_for: null,
    });
  }
  if (problem === "weak_poles") {
    // Deliberately not a verdict. MXAssess already shows the inline pole editor for this exact
    // case; a banner saying the same thing would read as two complaints about one problem, and
    // the model can't judge force-vs-event fairly when one end is still a placeholder. The
    // check is simply not formed until the poles are named.
    return null;
  }

  // ── Layer 2: judgment ─────────────────────────────────────────────────────────────────────
  const [{ data: project, error: projectError }, { data: answers, error: answersError }] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question, horizon").eq("id", projectId).single(),
    // Read here rather than through getOnboardingAnswers (actions/projects.ts): that builds its
    // own RLS-scoped client, and this module is client-injected so the admin path can reuse it.
    supabase.from("onboarding_answers").select("decision_5to10yr, owner_and_deadline, if_wrong_breaks").eq("project_id", projectId).maybeSingle(),
  ]);
  if (projectError) throw projectError;
  if (answersError) throw answersError;

  const [linkRes, siblingRes] = await Promise.all([
    supabase.from("event_signal_links").select("event_id").eq("signal_id", signalId),
    supabase.from("signals").select("title").eq("project_id", projectId).neq("id", signalId),
  ]);
  if (linkRes.error) throw linkRes.error;
  if (siblingRes.error) throw siblingRes.error;

  let linkedEventTitles: string[] = [];
  if (linkRes.data.length > 0) {
    const { data: linkedEvents, error: linkedEventsError } = await supabase
      .from("events")
      .select("title")
      .in(
        "id",
        linkRes.data.map((l) => l.event_id)
      );
    if (linkedEventsError) throw linkedEventsError;
    linkedEventTitles = linkedEvents.map((e) => e.title);
  }
  const siblingTitles = siblingRes.data.map((s) => s.title);

  const input = {
    focal_question: project.refined_focal_question ?? project.focal_question,
    horizon: project.horizon,
    decision_framing: answers
      ? { decision: answers.decision_5to10yr, owner: answers.owner_and_deadline, stakes: answers.if_wrong_breaks }
      : null,
    candidate: { title, body: signal.body, category: signal.category, pole_a: poleA, pole_b: poleB },
    linked_event_titles: linkedEventTitles,
    sibling_force_titles: siblingTitles,
  };

  const generate = async (retryNote?: string) =>
    runStructured({
      step: "matrix.qualify_force",
      projectId,
      taskPrompt: retryNote ? `${QUALIFY_TASK_PROMPT}\n\n${retryNote}` : QUALIFY_TASK_PROMPT,
      input,
      schema: QualifySchema,
      effort: "low",
    });

  let output = await generate();

  // A reframe that fails the same mechanical test the model was asked to satisfy is worse than
  // no reframe — the user would be offered a "fix" that trips the gate again. Retry once, then
  // keep the verdict and drop the proposal.
  const proposalIsSound = (o: z.infer<typeof QualifySchema>) =>
    !o.proposed || forceShapeProblem(o.proposed.title, o.proposed.pole_a, o.proposed.pole_b) === null;
  if (!proposalIsSound(output)) {
    output = await generate(
      "Your proposed force broke one of the title/pole rules above. Re-read them and return a title that names what varies, with two opposite end states — never a direction verb, a year, a generic pole, or the title repeated as a pole."
    );
  }
  const proposed = proposalIsSound(output) ? output.proposed : null;

  // Only an exact match counts: a near-miss would render as a reference to a force the user
  // cannot find, and this project's own rule is that a name shown to the user resolves to a
  // real row.
  const evidenceFor = output.evidence_for && siblingTitles.includes(output.evidence_for) ? output.evidence_for : null;

  return writeCheck(supabase, {
    ...base,
    verdict: output.verdict,
    source: "ai",
    reason: output.reason,
    proposed_title: proposed?.title ?? null,
    proposed_pole_a: proposed?.pole_a ?? null,
    proposed_pole_b: proposed?.pole_b ?? null,
    evidence_for: evidenceFor,
  });
}

async function writeCheck(supabase: Client, row: ForceCheckInsert): Promise<ForceCheck> {
  const { data, error } = await supabase.from("force_checks").upsert(row, { onConflict: "project_id,signal_id" }).select("*").single();
  if (error) throw error;
  return toForceCheck(data);
}
