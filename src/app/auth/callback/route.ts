// Email-confirmation landing route. Supabase's confirmation link (configured via
// emailRedirectTo in store.tsx's signUp call) points here with a `code` param;
// exchanging it establishes the real session before we hand off to onboarding.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Failures land on /login with ?confirmError=… so the sign-in page can explain them:
//  * "link": Supabase rejected the link (expired, or already used) and sent back an error.
//  * "session": the link was fine, so the email IS confirmed, but no session could be made here —
//    almost always because it was opened in another browser or app than the one that signed up.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code && (searchParams.get("error") || searchParams.get("error_code"))) {
    return NextResponse.redirect(`${origin}/login?confirmError=link`);
  }
  // Invite signups (store.tsx signUp with an inviteToken) land in an existing org, so they skip
  // onboarding. Only same-origin relative paths are honoured — never an open redirect.
  const nextParam = searchParams.get("next");
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/onboarding";

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?confirmError=${code ? "session" : "link"}`);
}
