import { NextResponse } from "next/server";
import { inviteMember, listPendingInvites } from "@/lib/actions/team";
import { errorResponse } from "@/lib/api/error-response";

// GET: pending invites (owners see them; anyone else gets []). POST { email, role }: invite.
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    return NextResponse.json(await listPendingInvites(params.id));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = (await request.json().catch(() => ({}))) as { email?: string; role?: string };
    return NextResponse.json(await inviteMember(params.id, { email: body.email ?? "", role: body.role ?? "" }), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
