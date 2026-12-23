import { NextResponse } from "next/server";
import { revokeInvite } from "@/lib/actions/team";
import { errorResponse } from "@/lib/api/error-response";

// DELETE: revoke a pending invite (its link stops working immediately).
export async function DELETE(_request: Request, { params }: { params: { id: string; inviteId: string } }) {
  try {
    await revokeInvite(params.id, params.inviteId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
