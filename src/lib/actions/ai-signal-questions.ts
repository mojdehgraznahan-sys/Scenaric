"use server";

// "✦ Word as questions" on Signals (design/2027-01-01-signals-events-flow Phase 3): signals that
// have no question yet — made before 0080, added by hand, grouped from the inbox, or edited since
// — get one, worded from their own title and two ends. Nothing else about a signal changes.
// Closed-book: it only rewords what's there.
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_UNCERTAINTY_CARTOGRAPHER } from "@/lib/ai/personas";

const MAX_PER_RUN = 30;

const QuestionsSchema = z.object({
  questions: z.array(z.object({ signal_id: z.string(), question: z.string() })),
});

const WORD_AS_QUESTIONS_TASK_PROMPT = `${PERSONA_UNCERTAINTY_CARTOGRAPHER}

Task: Word each force as ONE plain question a CEO would ask, whose two answers are the force's
pole_a and pole_b. Example: title "Customers' willingness to pay for speed", poles "Pay less" /
"Pay more" → "Will customers pay more for speed, or less?".

Input: { horizon, forces: [{ signal_id, title, pole_a, pole_b }] }

Rules:
- One question per force, for every force given. Copy signal_id exactly.
- 15 words or fewer, ends with "?", no jargon, no year.
- Both answers must be possible: never lean toward either pole, never add a claim the title and
  poles don't make.
- Never mention a methodology or book.

Output: { questions: [{ signal_id, question }] }`;

export type WordAsQuestionsResult = { ok: true; worded: number } | { ok: false; error: string };

export async function wordSignalsAsQuestions(projectId: string): Promise<WordAsQuestionsResult> {
  try {
    const supabase = createClient();
    const [projectRes, signalsRes] = await Promise.all([
      supabase.from("projects").select("horizon").eq("id", projectId).single(),
      supabase.from("signals").select("*").eq("project_id", projectId),
    ]);
    if (projectRes.error) throw projectRes.error;
    if (signalsRes.error) throw signalsRes.error;
    // `question` is undefined (not null) until 0080 runs: then there's nowhere to store one.
    const unworded = signalsRes.data.filter((s) => s.question === null && s.pole_a && s.pole_b).slice(0, MAX_PER_RUN);
    if (unworded.length === 0) return { ok: true, worded: 0 };

    const output = await runStructured({
      step: "signals.word_as_questions",
      projectId,
      taskPrompt: WORD_AS_QUESTIONS_TASK_PROMPT,
      input: {
        horizon: projectRes.data.horizon,
        forces: unworded.map((s) => ({ signal_id: s.id, title: s.title, pole_a: s.pole_a, pole_b: s.pole_b })),
      },
      schema: QuestionsSchema,
      effort: "low",
      maxTokens: 3000,
    });

    const ids = new Set(unworded.map((s) => s.id));
    let worded = 0;
    for (const q of output.questions) {
      const question = q.question.trim();
      if (!ids.has(q.signal_id) || !question.endsWith("?") || question.length > 140) continue;
      ids.delete(q.signal_id);
      // Only if still unworded: someone may have edited it meanwhile.
      const { error } = await supabase.from("signals").update({ question }).eq("id", q.signal_id).eq("project_id", projectId).is("question", null);
      if (error) console.error("[signal-questions] couldn't save a question", q.signal_id, error.message);
      else worded++;
    }
    revalidatePath("/signals");
    return { ok: true, worded };
  } catch (err) {
    console.error("[signal-questions] word as questions failed", err);
    return { ok: false, error: "Couldn't word your signals as questions. Try again." };
  }
}
