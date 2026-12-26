// Links in Supabase's emails land here (templates in the Supabase dashboard):
//   Confirm signup:  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
//   Reset password:  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
// The one-time token is checked here, on the server, so the link works in any browser or device.
// (The older /auth/callback only works in the browser that asked for the email; it stays for
// links sent before the templates changed.)
import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getPostSignInPath } from "@/lib/actions/me";

const TYPES: EmailOtpType[] = ["email", "signup", "recovery", "invite", "magiclink", "email_change"];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const type = TYPES.find((t) => t === typeParam) ?? null;
  const isRecovery = type === "recovery";
  const failed = isRecovery ? `${origin}/forgot-password?expired=1` : `${origin}/login?confirmError=link`;

  if (!tokenHash || !type) return NextResponse.redirect(failed);

  const supabase = createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return NextResponse.redirect(failed);

  // A reset link signs the person in for one purpose: choosing a new password.
  if (isRecovery) return NextResponse.redirect(`${origin}/reset-password`);

  // A confirmed sign-up: a new workspace goes to onboarding, an invitee to their team's projects.
  const next = searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : await getPostSignInPath();
  return NextResponse.redirect(`${origin}${safeNext}`);
}
