"use server";

// The "+ Add" box on Signals (design/2027-01-01-signals-events-flow Phase 6): the user types what
// they've noticed, or what could happen, and never has to know whether that's a signal or an
// event. This sorts it:
//   - event:  something that happens at a moment in time. Also says which signal it pushes, and
//             which way, when one fits.
//   - signal: something that could go either way over the years. Comes with a draft (question
//             and two ends) to edit.
//   - unsure: the app asks the user one plain question instead of guessing.
// Free rules first (a year, or a direction word, means it's an event: force-shape.ts), so the
// common cases need at most the matching call. The user can always overrule the call.
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_MACRO_SCOUT } from "@/lib/ai/personas";
import { FORCE_FRAMING_RULES } from "./force-writing-rules";
import { forceShapeProblem, titleHasYear, titleNamesDirection } from "@/lib/force-shape";
import { suggestForceForEvent, type SuggestForceResult } from "./ai-forces";
import type { SteepCategory } from "@/lib/types";

const STEEP = ["Social", "Technology", "Economic", "Ecological", "Political"] as const;

export interface SignalDraft {
  title: string;
  question: string | null;
  poleA: string;
  poleB: string;
  category: SteepCategory;
  body: string;
}

export type SortEntryResult =
  | { ok: true; kind: "event"; reason: string; match: SuggestForceResult | null }
  | { ok: true; kind: "signal"; reason: string; draft: SignalDraft | null }
  | { ok: true; kind: "unsure"; reason: string }
  | { ok: false; error: string };

const SortSchema = z.object({
  verdict: z.enum(["signal", "event", "unsure"]),
  reason: z.string(),
  match_signal_id: z.string().nullable(),
  side: z.enum(["a", "b"]).nullable(),
  match_rationale: z.string().nullable(),
  draft: z
    .object({
      title: z.string(),
      question: z.string(),
      pole_a: z.string(),
      pole_b: z.string(),
      category: z.enum(STEEP),
      body: z.string(),
    })
    .nullable(),
});

const SORT_TASK_PROMPT = `${PERSONA_MACRO_SCOUT}

Task: Someone new to scenario planning typed something they've noticed, or something that could
happen. Decide what it is, in plain words they'll understand:
- "event": ONE occurrence at a moment in time — someone does something, something is announced,
  launched, passed, fails. Someone could later say "that happened" or "it hasn't".
- "signal": something that could still go either way over the years, with two possible outcomes
  (a force).
- "unsure": it genuinely could be read either way. Say so rather than forcing a call.

Input: { focal_question, entry: { title, body }, signals: [{ id, title, pole_a, pole_b }] }

For an "event": if one of signals is genuinely what it's evidence of, set match_signal_id to its
id and side to "a" (it pushes toward pole_a) or "b" (toward pole_b), with match_rationale as one
short clause on the shared thread. Otherwise all three are null. draft is null.

For a "signal": draft it — the variable behind what they wrote, to be edited before saving:
${FORCE_FRAMING_RULES}
- question: the same force as ONE plain question whose two answers are pole_a and pole_b, 15
  words or fewer, ends with "?".
- body: one sentence on why it matters to the focal question.
match_signal_id, side and match_rationale are null.

For "unsure": everything except verdict and reason is null.

reason: one short, friendly sentence addressed to the person, e.g. "It names a single moment, so
it's an event: something that happens and pushes a signal one way." Never mention a methodology,
a book, ids or these instructions.

Output: { verdict, reason, match_signal_id, side, match_rationale, draft }`;

export async function sortEntry(projectId: string, entry: { title: string; body: string }): Promise<SortEntryResult> {
  try {
    const title = entry.title.trim();
    const body = entry.body.trim();
    if (title.length < 4) return { ok: false, error: "Write a few more words first." };

    // Free rules: a date or a direction word already makes it one moment, i.e. an event.
    if (titleHasYear(title) || titleNamesDirection(title)) {
      const match = await suggestForceForEvent(projectId, { title, body }).catch((err) => {
        console.error("[sort-entry] matching an event to a signal failed", err);
        return null;
      });
      return {
        ok: true,
        kind: "event",
        reason: titleHasYear(title)
          ? "It names a date, so it's a moment in time: an event that pushes a signal one way."
          : "It already says which way things go, so it's an event that pushes a signal one way.",
        match,
      };
    }

    const supabase = createClient();
    const [projectRes, signalsRes] = await Promise.all([
      supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single(),
      supabase.from("signals").select("id, title, pole_a, pole_b").eq("project_id", projectId),
    ]);
    if (projectRes.error) throw projectRes.error;
    if (signalsRes.error) throw signalsRes.error;

    const output = await runStructured({
      step: "signals.sort_entry",
      projectId,
      taskPrompt: SORT_TASK_PROMPT,
      input: {
        focal_question: projectRes.data.refined_focal_question ?? projectRes.data.focal_question,
        entry: { title, body },
        signals: signalsRes.data,
      },
      schema: SortSchema,
      effort: "low",
      maxTokens: 1500,
    });

    if (output.verdict === "event") {
      const valid = output.match_signal_id && output.side && signalsRes.data.some((s) => s.id === output.match_signal_id);
      return {
        ok: true,
        kind: "event",
        reason: output.reason,
        match: valid ? { signalId: output.match_signal_id!, side: output.side!, rationale: output.match_rationale ?? "" } : null,
      };
    }
    if (output.verdict === "signal") {
      const d = output.draft;
      // A draft that breaks the wording rules is left out; the user writes the ends themselves.
      const draft =
        d && !forceShapeProblem(d.title.trim(), d.pole_a.trim(), d.pole_b.trim())
          ? {
              title: d.title.trim(),
              question: d.question.trim().endsWith("?") ? d.question.trim() : null,
              poleA: d.pole_a.trim(),
              poleB: d.pole_b.trim(),
              category: d.category,
              body: d.body.trim(),
            }
          : null;
      return { ok: true, kind: "signal", reason: output.reason, draft };
    }
    return { ok: true, kind: "unsure", reason: output.reason };
  } catch (err) {
    console.error("[sort-entry] sorting an entry failed", err);
    return { ok: false, error: "Couldn't read that just now. Try again, or choose below." };
  }
}
