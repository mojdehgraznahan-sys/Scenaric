import { NextResponse } from "next/server";
import { researchIndustry } from "@/lib/actions/ai-industry-research";
import { errorResponse } from "@/lib/api/error-response";

// POST /projects/:id/research — the industry research panel (onboarding and Settings › Project).
// A route rather than a server action on purpose: Next.js sends a page's server actions one at a
// time, so a minute-long web search run as an action would hold up every autosave and the story
// draft queued behind it. Onboarding starts this in the background, so it must not block them.
export const maxDuration = 300;

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  try {
    return NextResponse.json(await researchIndustry(params.id));
  } catch (err) {
    return errorResponse(err);
  }
}
