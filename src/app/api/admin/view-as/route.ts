import { NextResponse } from "next/server";
import { setViewingOrg } from "@/lib/actions/admin";
import { errorResponse } from "@/lib/api/error-response";
import { ValidationError } from "@/lib/ai/errors";

// POST { orgId }: enter view-as for that org. POST { orgId: null }: exit. Super admins only.
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { orgId?: unknown };
    if (body.orgId !== null && typeof body.orgId !== "string") throw new ValidationError("orgId must be a workspace id or null.");
    await setViewingOrg(body.orgId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
