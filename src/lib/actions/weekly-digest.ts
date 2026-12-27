"use server";

// Scenario digest email — AI Analyst tab's "Digest email" frequency (Weekly by default)
// (project_ai_settings.digest_frequency, 0067). New email infrastructure: this is the
// first place this codebase sends outbound email (via Resend) — see RESEND_API_KEY/
// RESEND_FROM_EMAIL in .env.local.example.
//
// Digest content reuses summarizeWeekSignals (ai-home-tasks.ts, already built for the Home
// dashboard's Ask AI "Summarize this week's signals" task — same STEEP-grouped real signal
// summary, already ai_runs-logged) rather than re-deriving it, plus real pending-alert (action
// cards) and recent-news counts via the same simple queries dashboard.ts/news.ts already use.
import { escapeHtml, getFromAddress, getResendClient } from "@/lib/email";
import { summarizeWeekSignals } from "./ai-home-tasks";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/** The digest's period: weekly by default; monthly/quarterly/yearly digests cover that span. */
export interface DigestPeriod {
  adjective: string; // "Weekly"
  noun: string; // "week"
  days: number;
}
// Not exported: a "use server" file may only export async functions (a const breaks the build).
const WEEKLY_DIGEST: DigestPeriod = { adjective: "Weekly", noun: "week", days: 7 };

function renderDigestHtml(
  projectName: string,
  weekSignals: Awaited<ReturnType<typeof summarizeWeekSignals>>,
  pendingAlerts: number,
  newsThisWeek: number,
  period: DigestPeriod
): string {
  const categoriesHtml =
    weekSignals.totalSignals === 0
      ? `<p>No new signals this ${period.noun}.</p>`
      : weekSignals.categories
          .map((c) => `<p><strong>${escapeHtml(c.category)}</strong> (${c.count}) — ${escapeHtml(c.summary)}</p>`)
          .join("");
  return `
    <h2>${period.adjective} digest — ${escapeHtml(projectName)}</h2>
    <p>${weekSignals.totalSignals} new signal(s) this ${period.noun}, ${pendingAlerts} pending alert(s), ${newsThisWeek} news item(s) pulled.</p>
    ${categoriesHtml}
  `;
}

export async function computeAndSendDigestForProject(
  supabase: SupabaseClient<Database>,
  projectId: string,
  period: DigestPeriod = WEEKLY_DIGEST
): Promise<{ recipients: number }> {
  const { data: project, error: projectError } = await supabase.from("projects").select("name, org_id").eq("id", projectId).single();
  if (projectError) throw projectError;

  // Opt-in (0074): only the people who chose to get this project's digest, and only while they're
  // still in its workspace. Nobody opted in means nothing is sent.
  const { data: optedIn, error: optedInError } = await supabase.from("digest_recipients").select("profile_id").eq("project_id", projectId);
  if (optedInError) throw optedInError;
  if (optedIn.length === 0) return { recipients: 0 };
  const { data: recipients, error: recipientsError } = await supabase
    .from("profiles")
    .select("email")
    .eq("org_id", project.org_id)
    .in(
      "id",
      optedIn.map((r) => r.profile_id)
    );
  if (recipientsError) throw recipientsError;
  if (recipients.length === 0) return { recipients: 0 };

  const sevenDaysAgo = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000).toISOString();
  const [weekSignals, { count: pendingAlerts }, { count: newsThisWeek }] = await Promise.all([
    summarizeWeekSignals(projectId, supabase, period.days),
    supabase.from("action_cards").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "pending"),
    supabase.from("news_items").select("id", { count: "exact", head: true }).eq("project_id", projectId).gte("created_at", sevenDaysAgo),
  ]);

  const fromAddress = getFromAddress("the weekly digest");
  const resend = getResendClient("the weekly digest");
  const { error: sendError } = await resend.emails.send({
    from: fromAddress,
    to: recipients.map((r) => r.email),
    subject: `Scenaric ${period.adjective.toLowerCase()} digest — ${project.name}`,
    html: renderDigestHtml(project.name, weekSignals, pendingAlerts ?? 0, newsThisWeek ?? 0, period),
  });
  if (sendError) throw new Error(sendError.message);

  return { recipients: recipients.length };
}

