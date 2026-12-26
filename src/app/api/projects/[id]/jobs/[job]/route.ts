import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runJobNow } from "@/lib/scheduled-jobs";
import { errorResponse } from "@/lib/api/error-response";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/ai/errors";
import { SCHEDULED_JOBS, type ScheduledJob } from "@/lib/scheduling";

// POST /api/projects/:id/jobs/:job — "Run now" in Settings › AI Analyst. A route rather than a
// server action so it can run for up to five minutes, like the scheduled runs. Runs as the
// server (the jobs write across tables), so it first checks the person can edit this project.
export const maxDuration = 300;

export async function POST(_request: Request, { params }: { params: { id: string; job: string } }) {
  try {
    const job = SCHEDULED_JOBS.find((j) => j === params.job) as ScheduledJob | undefined;
    if (!job) throw new ValidationError("Unknown job.");

    const supabase = createClient();
    const [{ data: project }, { data: role }] = await Promise.all([
      supabase.from("projects").select("id").eq("id", params.id).maybeSingle(),
      supabase.rpc("current_org_role"),
    ]);
    if (!project) throw new NotFoundError("Project not found.");
    if (!role || role === "viewer") throw new ForbiddenError("You have view-only access to this workspace.");

    return NextResponse.json(await runJobNow(params.id, job));
  } catch (err) {
    return errorResponse(err);
  }
}
