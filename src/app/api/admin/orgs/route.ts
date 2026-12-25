import { NextResponse } from "next/server";
import { listOrgsForAdmin } from "@/lib/actions/admin";
import { errorResponse } from "@/lib/api/error-response";

// GET: every org with members, projects and progress — super admins only (403 otherwise).
// Per-request by nature (session cookie); explicit so it's never considered for build-time prerender.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listOrgsForAdmin());
  } catch (err) {
    return errorResponse(err);
  }
}
