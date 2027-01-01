import { NextResponse } from "next/server";
import { findWhatsMissing } from "@/lib/actions/ai-whats-missing";
import { errorResponse } from "@/lib/api/error-response";

// POST /projects/:id/whats-missing — "What are you missing?" on Signals. A route rather than a
// server action: it searches the web for up to a minute, and a page's server actions run one at a
// time, so as an action it would hold up keeping and removing suggestions meanwhile.
// Body: { auto?: boolean } — the automatic run after the first signals are kept, which does
// nothing if it already ran for this project.
export const maxDuration = 180;

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = (await request.json().catch(() => ({}))) as { auto?: unknown };
    return NextResponse.json(await findWhatsMissing(params.id, { auto: body.auto === true }));
  } catch (err) {
    return errorResponse(err);
  }
}
