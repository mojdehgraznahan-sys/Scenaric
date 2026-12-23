import { NextResponse } from "next/server";
import { changeMemberRole, removeMember } from "@/lib/actions/team";
import { errorResponse } from "@/lib/api/error-response";

// PATCH { role }: change a member's role. DELETE: remove them from the workspace. Owners only.
export async function PATCH(request: Request, { params }: { params: { id: string; userId: string } }) {
  try {
    const body = (await request.json().catch(() => ({}))) as { role?: string };
    await changeMemberRole(params.id, params.userId, body.role ?? "");
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string; userId: string } }) {
  try {
    await removeMember(params.id, params.userId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
