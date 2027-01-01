import { NextResponse } from "next/server";
import { draftEventsForProposal } from "@/lib/actions/ai-draft-events";
import { createClient } from "@/lib/supabase/server";
import { errorResponse } from "@/lib/api/error-response";

// POST /projects/:id/force-proposals/:proposalId/draft-events — drafts the events shown under a
// suggested signal on the Signals review, before the user decides to keep it
// (design/2027-01-01-signals-events-flow Phase 3). A route rather than a server action: the page
// drafts several suggestions at once, and a page's server actions run one at a time.
export const maxDuration = 120;

export async function POST(_request: Request, { params }: { params: { id: string; proposalId: string } }) {
  try {
    const result = await draftEventsForProposal(params.id, params.proposalId);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("event_proposals")
      .select("*")
      .eq("project_id", params.id)
      .eq("force_proposal_id", params.proposalId)
      .eq("status", "proposed")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ created: result.created, draftedAt: result.draftedAt, proposals: data });
  } catch (err) {
    return errorResponse(err);
  }
}
