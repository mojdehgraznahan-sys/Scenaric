import { NextResponse } from "next/server";
import { acceptInvite } from "@/lib/actions/invites";
import { errorResponse } from "@/lib/api/error-response";

// POST: the signed-in user joins the invite's org (accept_invite RPC checks the email matches).
// Sits under the public /api/invites/ prefix, so the RPC's own auth check is what guards it.
export async function POST(_request: Request, { params }: { params: { token: string } }) {
  try {
    return NextResponse.json(await acceptInvite(params.token));
  } catch (err) {
    return errorResponse(err);
  }
}
