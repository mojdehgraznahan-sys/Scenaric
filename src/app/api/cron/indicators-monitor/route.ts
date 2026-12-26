import { NextResponse } from "next/server";
import { runScheduledJob } from "@/lib/scheduled-jobs";
import { describeError } from "@/lib/api/error-response";

// Vercel Cron target (vercel.json): Sunday evening, UTC. Runs the "indicator_monitoring" job for every project
// whose frequency (Settings › AI Analyst) makes it due today, within its workspace's monthly
// limit — see src/lib/scheduled-jobs.ts and src/lib/scheduling.ts. Protected by CRON_SECRET
// (Vercel sends `Authorization: Bearer $CRON_SECRET`); src/middleware.ts lets /api/cron/ through
// without a session for that reason.
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 500 });
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await runScheduledJob("indicator_monitoring"));
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
