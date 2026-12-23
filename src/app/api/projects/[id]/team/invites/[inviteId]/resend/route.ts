import { NextResponse } from "next/server";
import { resendInvite } from "@/lib/actions/team";
import { errorResponse } from "@/lib/api/error-response";

// POST: rotate the invite's link, extend its expiry, and email it again.
export async function POST(_request: Request, { params }: { params: { id: string; inviteId: string } }) {
  try {
    return NextResponse.json(await resendInvite(params.id, params.inviteId));
  } catch (err) {
    return errorResponse(err);
  }
}
