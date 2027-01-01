import "server-only";

// Saving suggested signals (force_proposals) on a database that may be a migration or two behind.
// Shared by suggestForces (ai-suggest-forces.ts) and "What are you missing?" (ai-whats-missing.ts).
// Plain module, not "use server": it takes the caller's client and isn't callable from the browser.
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

export type ProposalInsert = Database["public"]["Tables"]["force_proposals"]["Insert"];

// Until the migrations run, force_proposals is missing columns: 0080 adds `question`, 0079 adds
// the citation columns and the 'research' source. Each retry drops what the database can't take
// yet (research-based suggestions need 0079), so suggesting never breaks on a database that's a
// migration or two behind.
export async function insertProposals(supabase: ReturnType<typeof createClient>, rows: ProposalInsert[]): Promise<ProposalInsert[]> {
  const attempts: ((r: ProposalInsert[]) => ProposalInsert[])[] = [
    (r) => r,
    (r) => r.map((row) => without(row, ["question"])),
    (r) => r.filter((row) => row.source !== "research").map((row) => without(row, ["question", "citation_title", "citation_url"])),
  ];
  let lastError: unknown = null;
  for (const shape of attempts) {
    const batch = shape(rows);
    if (batch.length === 0) return [];
    const { error } = await supabase.from("force_proposals").insert(batch);
    if (!error) {
      if (lastError) console.error("[suggest-forces] saved without columns the database doesn't have yet (migrations 0079/0080)");
      return batch;
    }
    const behind = error.code === "23514" || error.code === "42703" || error.code === "PGRST204";
    if (!behind) throw error;
    lastError = error;
  }
  throw lastError;
}

function without(row: ProposalInsert, keys: (keyof ProposalInsert)[]): ProposalInsert {
  const copy = { ...row };
  for (const k of keys) delete copy[k];
  return copy;
}

// A question that doesn't read as one is left out; the card then shows the title.
export function cleanQuestion(q: string): string | null {
  const t = q.trim();
  return t.endsWith("?") && t.length <= 140 ? t : null;
}
