"use server";

// Knowledge Base -> Signals (design/06-kb-to-signals): groups a project's own insights into
// driving forces (events follow when a force is confirmed), so a user who's uploaded sources doesn't
// land on a blank Signals page. Same closed-book, "never invent, only organize what's given"
// discipline as ai-forces.ts's groupInboxIntoForces/generateForPole — and, like those, this
// stages into force_proposals/event_proposals rather than writing signals/events directly.
// See 0044_research_suggestions_grounded_signals.sql's comment: an earlier version of this
// exact shape (ai-signals.ts's suggestSignals) wrote straight into signals+signal_insight_links
// with no review step, and was moved to a staged+confirm flow specifically because that
// violated the "never auto-insert research findings" rule enforced everywhere else.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runStructured } from "@/lib/ai/client";
import { createClient } from "@/lib/supabase/server";
import { getOnboardingAnswers } from "./projects";
import { FORCE_FRAMING_RULES, validateForceCandidate } from "./force-writing-rules";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";

const STEEP = ["Social", "Technology", "Economic", "Ecological", "Political"] as const;

// Deliberately NOT imported from ai-forces.ts — that file imports deriveEventsForForce from
// this one (confirmForceProposal calls it once a KB-derived force is confirmed), so importing
// back from there would create a circular module dependency between the two action files.
async function getProjectFocalQuestion(projectId: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single();
  if (error) throw error;
  return data.refined_focal_question ?? data.focal_question;
}

/* ─────────────────────────── deriveForcesFromInsights ─────────────────────────── */

const DeriveForcesSchema = z.object({
  forces: z
    .array(
      z.object({
        title: z.string(),
        pole_a: z.string(),
        pole_b: z.string(),
        body: z.string(),
        category: z.enum(STEEP),
        impact: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        uncertainty: z.enum(["Low", "Medium", "High"]),
        from_insight_ids: z.array(z.string()).min(1),
        rationale: z.string(),
      })
    )
    .max(9),
  attach_to_existing: z.array(z.object({ signal_id: z.string(), insight_ids: z.array(z.string()) })),
  unused_insight_ids: z.array(z.string()),
});

const DERIVE_FORCES_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: You are helping a CEO map how their business could play
out over the next {horizon} in {industry}, for the decision: {focal} — not summarizing their
Knowledge Base back to them. Below are insights extracted from their own documents, interviews,
surveys and web sources. Group them into driving forces: forward-looking uncertainties that
matter to this decision and could go two different ways over the horizon. The insights are
your evidence for inferring each force — they are never the force itself.

Input: { focal_question, horizon, industry, onboarding: { awake, decision, given, open, actors },
         insights: [{ id, category, text, confidence, source_name }],
         existing_signals: [{ id, title, body, category }],
         awaiting_review: string[] /* titles of suggested forces the team hasn't reviewed yet */ }

For each force, return:
${FORCE_FRAMING_RULES}
- impact 1-5: how much the force would change the decision, not how important it is to the
  industry.
- uncertainty: Low, Medium or High over the horizon.
- from_insight_ids: the ids of the insights that support it. At least one.
- rationale: one sentence on why these insights belong together.

Rules:
- Use only the insights given. Do not invent forces with no supporting insight.
- Don't create a force that duplicates an existing one (check meaning, not wording) — instead
  return it under attach_to_existing: [{ signal_id, insight_ids }].
- Never return a force that duplicates one in awaiting_review (check meaning, not wording):
  the team will see that one already.
- Return 4 to 9 forces total (new + attached). List insights that fit nowhere in
  unused_insight_ids.

Output schema:
{ forces: [{ title, pole_a, pole_b, body, category, impact, uncertainty, from_insight_ids,
             rationale }],
  attach_to_existing: [{ signal_id, insight_ids }], unused_insight_ids: [string] }`;

export interface DeriveForcesResult {
  proposalBatchId: string;
  proposalCount: number;
}

export async function deriveForcesFromInsights(projectId: string): Promise<DeriveForcesResult> {
  const supabase = createClient();
  const focalQuestion = await getProjectFocalQuestion(projectId);

  const { data: project, error: projectError } = await supabase.from("projects").select("horizon, industry").eq("id", projectId).single();
  if (projectError) throw projectError;

  const onboarding = await getOnboardingAnswers(projectId);

  const { data: insights, error: insightsError } = await supabase
    .from("insights")
    .select("id, category, text, confidence, source_id")
    .eq("project_id", projectId);
  if (insightsError) throw insightsError;
  if (insights.length === 0) {
    return { proposalBatchId: "", proposalCount: 0 };
  }

  const sourceIds = Array.from(new Set(insights.map((i) => i.source_id).filter((id): id is string => id != null)));
  const sourceNameById = new Map<string, string>();
  if (sourceIds.length > 0) {
    const { data: sources, error: sourcesError } = await supabase.from("sources").select("id, name").in("id", sourceIds);
    if (sourcesError) throw sourcesError;
    for (const s of sources) sourceNameById.set(s.id, s.name);
  }

  const { data: signals, error: signalsError } = await supabase.from("signals").select("id, title, body, category").eq("project_id", projectId);
  if (signalsError) throw signalsError;
  // Suggested forces still waiting for review (e.g. the story's, from onboarding) — without these
  // the same force comes back a second time, once from the story and once from the KB.
  const { data: pending, error: pendingError } = await supabase.from("force_proposals").select("title").eq("project_id", projectId).eq("status", "proposed");
  if (pendingError) throw pendingError;

  const runOnce = () =>
    runStructured({
      step: "signals.derive.forces",
      projectId,
      taskPrompt: DERIVE_FORCES_TASK_PROMPT,
      input: {
        focal_question: focalQuestion,
        horizon: project.horizon,
        industry: project.industry,
        onboarding: onboarding
          ? { awake: onboarding.awake, decision: onboarding.decision, given: onboarding.given, open: onboarding.uncert ?? onboarding.open, actors: onboarding.actors }
          : null,
        insights: insights.map((i) => ({
          id: i.id,
          category: i.category,
          text: i.text,
          confidence: i.confidence,
          source_name: i.source_id ? sourceNameById.get(i.source_id) ?? null : null,
        })),
        existing_signals: signals.map((s) => ({ id: s.id, title: s.title, body: s.body, category: s.category })),
        awaiting_review: pending.map((p) => p.title),
      },
      schema: DeriveForcesSchema,
      effort: "medium",
      maxTokens: 6000,
    });

  let output = await runOnce();
  const insightIds = new Set(insights.map((i) => i.id));
  const signalIds = new Set(signals.map((s) => s.id));
  const insightTextById = new Map(insights.map((i) => [i.id, i.text]));

  // Checks the force against its OWN grounding insights' text — not just a direction-verb/year
  // filter, but the "did you just restate the Knowledge Base" check this fix exists for.
  const isValidForce = (f: z.infer<typeof DeriveForcesSchema>["forces"][number]) =>
    f.from_insight_ids.every((id) => insightIds.has(id)) &&
    validateForceCandidate({ title: f.title, body: f.body, poleA: f.pole_a, poleB: f.pole_b }, f.from_insight_ids.map((id) => insightTextById.get(id) ?? ""));

  const validate = (o: z.infer<typeof DeriveForcesSchema>) =>
    o.forces.every(isValidForce) && o.attach_to_existing.every((a) => signalIds.has(a.signal_id) && a.insight_ids.every((id) => insightIds.has(id)));

  if (!validate(output)) {
    output = await runOnce();
    // Drop anything still invalid on the second attempt rather than failing the whole run —
    // partial, correct results beat none.
    output = {
      ...output,
      forces: output.forces.filter(isValidForce),
      attach_to_existing: output.attach_to_existing.filter((a) => signalIds.has(a.signal_id) && a.insight_ids.every((id) => insightIds.has(id))),
    };
  }

  // attach_to_existing adds grounding metadata to an already-reviewed signal — no new visible
  // content, so this writes directly rather than through a proposal (see ai-signals-derive.ts's
  // header comment / the plan's Context section for why that line is drawn here).
  for (const a of output.attach_to_existing) {
    if (a.insight_ids.length === 0) continue;
    const { error } = await supabase
      .from("signal_insight_links")
      .upsert(a.insight_ids.map((insight_id) => ({ project_id: projectId, signal_id: a.signal_id, insight_id })), { onConflict: "signal_id,insight_id" });
    if (error) console.error("[signals-derive] failed to attach insights to existing signal", a.signal_id, error);
  }

  // Backstop for the prompt rule: drop exact-title repeats of existing or pending forces.
  const norm = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const taken = new Set([...signals.map((s) => norm(s.title)), ...pending.map((p) => norm(p.title))]);
  output = { ...output, forces: output.forces.filter((f) => !taken.has(norm(f.title))) };

  if (output.forces.length === 0) {
    return { proposalBatchId: "", proposalCount: 0 };
  }

  const batchId = crypto.randomUUID();
  const rows = output.forces.map((f) => ({
    project_id: projectId,
    kind: "new_force" as const,
    title: f.title,
    category: f.category,
    pole_a: f.pole_a,
    pole_b: f.pole_b,
    member_links: [],
    rationale: f.rationale,
    batch_id: batchId,
    grounded_insight_ids: f.from_insight_ids,
    source: "knowledge_base" as const,
  }));

  const { data: inserted, error: insertError } = await supabase.from("force_proposals").insert(rows).select();
  if (insertError) throw insertError;

  revalidatePath("/signals");
  return { proposalBatchId: batchId, proposalCount: inserted.length };
}

// Events for a confirmed force are now drafted by draftEventsForForce (ai-draft-events.ts) for
// every confirmed force — Knowledge Base, story or wider view — with a basis label on each.
