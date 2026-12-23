import { NextResponse } from "next/server";
import { listOrgsForAdmin } from "@/lib/actions/admin";
import { errorResponse } from "@/lib/api/error-response";

// GET: every org with members, projects and progress — super admins only (403 otherwise).
export async function GET() {
  try {
    return NextResponse.json(await listOrgsForAdmin());
  } catch (err) {
    return errorResponse(err);
  }
}
