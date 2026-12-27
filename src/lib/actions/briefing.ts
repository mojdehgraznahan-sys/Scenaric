"use server";

// "Send" on the executive briefing (2026-12-27, beta feedback). It used to only flip the button
// to "Sent". Now it rebuilds the brief on the server from current data (the same buildBriefing
// the window uses), checks every recipient belongs to the project's workspace, and emails it.
// Nothing sends on a schedule: the weekly digest is a separate email (weekly-digest.ts).
import { createClient } from "@/lib/supabase/server";
import { getFromAddress, getResendClient, requestOrigin } from "@/lib/email";
import { buildBriefing, EMPTY_BRIEF_REASON, renderBriefingHtml, type BriefAudience } from "@/lib/briefing";
import { getDecisionsData } from "./decisions";

export type SendBriefingResult = { ok: true; sent: number } | { ok: false; error: string };

export async function sendBriefing(projectId: string, audience: BriefAudience, recipientIds: string[]): Promise<SendBriefingResult> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Please sign in again." };
  const ids = Array.from(new Set(recipientIds));
  if (ids.length === 0) return { ok: false, error: "Choose at least one person to send it to." };

  const { data: project, error: projectError } = await supabase.from("projects").select("name, org_id").eq("id", projectId).maybeSingle();
  if (projectError || !project) return { ok: false, error: "Couldn't find this project." };

  // Recipients must be members of this project's workspace; anything else is refused outright.
  const { data: people, error: peopleError } = await supabase.from("profiles").select("id, email").eq("org_id", project.org_id).in("id", ids);
  if (peopleError) return { ok: false, error: "Couldn't check the recipients. Try again." };
  if (people.length !== ids.length) return { ok: false, error: "Some recipients aren't members of this workspace." };

  const [data, { data: scenarioRows }] = await Promise.all([
    getDecisionsData(projectId),
    supabase.from("scenarios").select("id, name, color").eq("project_id", projectId).eq("is_archived", false),
  ]);
  const brief = buildBriefing(data, scenarioRows ?? [], audience);
  if (!brief.hasContent) return { ok: false, error: EMPTY_BRIEF_REASON };

  let appUrl: string | null = null;
  try {
    appUrl = requestOrigin();
  } catch {
    appUrl = null;
  }

  try {
    const resend = getResendClient("the executive briefing");
    const { error } = await resend.emails.send({
      from: getFromAddress("the executive briefing"),
      to: people.map((p) => p.email),
      subject: `${audience} brief · ${project.name}`,
      html: renderBriefingHtml(project.name, brief, audience, appUrl),
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("[briefing] send failed", err);
    return { ok: false, error: "Couldn't send the brief. Try again in a moment." };
  }
  return { ok: true, sent: people.length };
}
