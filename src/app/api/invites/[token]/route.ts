import { NextResponse } from "next/server";
import { getInvitePreview } from "@/lib/actions/invites";
import { errorResponse } from "@/lib/api/error-response";

// GET: public preview of one invite (org, inviter, email, role, status) for /invite/[token].
// Public in src/middleware.ts — the invitee may not have an account yet.
export async function GET(_request: Request, { params }: { params: { token: string } }) {
  try {
    const preview = await getInvitePreview(params.token);
    if (!preview) return NextResponse.json({ error: "This invite link isn't valid." }, { status: 404 });
    return NextResponse.json(preview);
  } catch (err) {
    return errorResponse(err);
  }
}
