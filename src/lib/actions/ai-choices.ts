"use server";

// Matrix v3's choice drafter (design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md,
// Prompt 3 "draft-choices"). The handoff specifies a Supabase Edge Function; this codebase has
// no supabase/functions directory and runs every model call as a "use server" action through
// runStructured (zod schema + persona + per-project ai_runs token accounting), so it's built
// that way here — same ai-X.ts / X.ts split as ai-matrix.ts vs matrix.ts.
//
// The drafting itself lives in lib/choices/draft-core.ts, which takes its Supabase client as an
// argument: this action passes the RLS-scoped one, while the admin backfill (choices-backfill
// .ts) passes the service-role client. See that file's header for why the client can't just be
// a parameter on this action.
import { createClient } from "@/lib/supabase/server";
import { draftChoicesWith, type StrategicChoice } from "@/lib/choices/draft-core";

export async function draftStrategicChoices(projectId: string): Promise<StrategicChoice[]> {
  return draftChoicesWith(createClient(), projectId);
}
