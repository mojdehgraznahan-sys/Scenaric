import { NextResponse } from "next/server";
import { backfillStrategicChoices } from "@/lib/actions/choices-backfill";
import { errorResponse } from "@/lib/api/error-response";

// POST { apply: boolean } — Matrix v3 choices backfill (choices-backfill.ts), from /admin's
// Maintenance card. Dry run (apply:false) makes no model calls and writes nothing; apply drafts
// choices (one model call per project that has none) and pre-fills bets. Super admins only —
// enforced inside backfillStrategicChoices.
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { apply?: unknown };
    return NextResponse.json(await backfillStrategicChoices({ apply: body.apply === true }));
  } catch (err) {
    return errorResponse(err);
  }
}
