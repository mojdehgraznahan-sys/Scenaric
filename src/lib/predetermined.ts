// "Plan around it" forces (predetermined elements) as Strategy's AI reads them: forces placed in
// the top-left quadrant of the current grid (matrix_placements_v, Matrix v2–v4), with the end the
// team expects them to settle on folded into the body. Replaces reads of the retired star-rating
// matrix_dots.bucket = 'predetermined', which ignored everything placed since v2.
// Not a "use server" module on purpose: it takes the caller's server client and is only imported
// by server actions, so it is never exposed as a callable action of its own.
import type { createClient } from "@/lib/supabase/server";

export async function loadPredeterminedElements(supabase: ReturnType<typeof createClient>, projectId: string): Promise<{ id: string; title: string; body: string }[]> {
  const { data: rows, error } = await supabase.from("matrix_placements_v").select("signal_id, settled_pole").eq("project_id", projectId).eq("quadrant", "predetermined");
  if (error) throw error;
  if (rows.length === 0) return [];
  const settledBy = new Map(rows.map((r) => [r.signal_id, r.settled_pole]));
  const { data: signalRows, error: signalsError } = await supabase
    .from("signals")
    .select("id, title, body")
    .in(
      "id",
      rows.map((r) => r.signal_id)
    );
  if (signalsError) throw signalsError;
  return signalRows.map((s) => {
    const expected = settledBy.get(s.id);
    return { id: s.id, title: s.title, body: expected ? `${s.body ?? ""}${s.body ? " " : ""}Expected in every future: ${expected}.` : s.body ?? "" };
  });
}
