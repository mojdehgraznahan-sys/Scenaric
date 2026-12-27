"use client";

// Auth — login + signup. Faithful Tailwind/shadcn port of the handoff auth.jsx.
// Rendered by both /login and /signup routes via the `mode` prop.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { getPostSignInPath } from "@/lib/actions/me";

// Set by /auth/callback when an email confirmation link couldn't sign the user in.
const CONFIRM_MESSAGES: Record<string, string> = {
  session: "Your email is confirmed. That link was opened in a different browser or app, so sign in here to continue.",
  link: "That confirmation link has expired or was already used. If you've confirmed your email before, sign in. Otherwise, sign up again to get a new link.",
};
const MAX_NAME = 80;

const ACCOUNT_TYPES = [
  { id: "self", title: "For myself / my team", body: "Personal or team planning" },
  { id: "client", title: "For client organisations", body: "Multiple client projects" },
];

// `invite` (from /invite/[token]): the email is fixed to the invited address, signup carries the
// token so the new account joins that org, and tab switches stay on the invite page instead of
// navigating to /login or /signup. After signing in, the invite page itself takes over (it
// watches store.authed) to show the accept step.
export interface AuthFormInvite {
  token: string;
  email: string;
  orgName: string;
}

export function AuthForm({ mode = "login", invite }: { mode?: "login" | "signup"; invite?: AuthFormInvite }) {
  const store = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = React.useState<"login" | "signup">(mode);
  const [name, setName] = React.useState("");
  // The company names the new workspace (handle_new_user, 0076). Invitees join an existing one.
  const [company, setCompany] = React.useState("");
  const [email, setEmail] = React.useState(invite?.email ?? "");
  const [pwd, setPwd] = React.useState("");
  const [accountType, setAccountType] = React.useState(store.accountType || "self");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [checkEmail, setCheckEmail] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    setTab(mode);
  }, [mode]);

  // Read once from the URL (window, not useSearchParams, so the auth pages need no Suspense).
  React.useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("confirmError");
    if (code) setNotice(CONFIRM_MESSAGES[code] ?? CONFIRM_MESSAGES.session);
  }, []);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setSubmitting(true);
    if (!invite) store.setAccountType(accountType);

    if (tab === "signup") {
      const trimmedName = name.trim();
      const trimmedCompany = company.trim();
      if (!trimmedName) {
        setSubmitting(false);
        setError("Enter your first name.");
        return;
      }
      if (trimmedName.length > MAX_NAME) {
        setSubmitting(false);
        setError(`Keep your name under ${MAX_NAME} characters.`);
        return;
      }
      if (!invite && !trimmedCompany) {
        setSubmitting(false);
        setError("Enter your company.");
        return;
      }
      if (trimmedCompany.length > MAX_NAME) {
        setSubmitting(false);
        setError(`Keep the company name under ${MAX_NAME} characters.`);
        return;
      }
      const { error: authError, needsEmailConfirmation } = await store.signUp(email, pwd, {
        name: trimmedName,
        ...(invite ? {} : { company: trimmedCompany }),
        ...(invite ? { inviteToken: invite.token } : {}),
      });
      setSubmitting(false);
      if (authError) {
        setError(authError);
        return;
      }
      if (needsEmailConfirmation) {
        setCheckEmail(true);
        return;
      }
      // An invite signup lands straight in the inviting org's existing projects.
      navigate(invite ? "/projects" : "/onboarding");
      return;
    }

    const { error: authError } = await store.signIn(email, pwd);
    if (authError) {
      setSubmitting(false);
      setError(authError);
      return;
    }
    if (invite) {
      setSubmitting(false);
      return;
    }
    // A workspace with no projects yet goes to onboarding to make its first one.
    const next = await getPostSignInPath().catch(() => "/projects" as const);
    setSubmitting(false);
    navigate(next);
  };

  return (
    <div data-screen-label="Auth" className="flex min-h-screen bg-white">
      {/* Left panel — quote (hidden under 900px) */}
      <div className="relative hidden w-1/2 flex-col bg-brand-dark p-10 text-white min-[901px]:flex">
        <div className="flex items-center gap-2.5">
          <Icons.Logo size={26} reverse />
          <span className="text-sm font-semibold">Scenaric.ai</span>
        </div>
        <div className="flex max-w-[460px] flex-1 flex-col justify-center">
          <blockquote className="m-0 text-[21px] italic leading-[1.5] tracking-[-0.005em] text-white/70">
            &quot;Scenarios are not predictions. They are stories about the future that help us make better decisions
            today.&quot;
          </blockquote>
          <div className="mt-[22px] font-mono text-[13px] text-white/40">— PETER SCHWARTZ</div>
        </div>
        <div className="text-xs text-white/40">© 2026 Scenaric.ai</div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 items-center justify-center bg-white p-10">
        <div className="w-full max-w-[380px]">
          {checkEmail ? (
            <div className="flex flex-col gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-orangeLight">
                <Icons.Radio size={18} stroke="#F97316" />
              </div>
              <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">Check your email</h1>
              <p className="text-sm text-muted-foreground">
                We sent a confirmation link to <span className="font-medium text-brand-dark">{email}</span>. Click it to
                activate your account and{" "}
                {invite ? <>join {invite.orgName}.</> : "continue setting up your first project."}
              </p>
              <button
                onClick={() => {
                  setCheckEmail(false);
                  setTab("login");
                  if (!invite) navigate("/login");
                }}
                className="mt-2 cursor-pointer self-start text-[13px] text-brand-orange underline"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <>
              {/* Tab toggle */}
              <div className="mb-7 flex gap-6 border-b border-border">
            <button
              onClick={() => {
                setTab("login");
                if (!invite) navigate("/login");
              }}
              className={cn(
                "-mb-px border-b-2 px-0.5 py-2 text-[13px] font-medium",
                tab === "login" ? "border-brand-orange text-brand-orange" : "border-transparent text-muted-foreground"
              )}
            >
              Sign in
            </button>
            <button
              onClick={() => {
                setTab("signup");
                if (!invite) navigate("/signup");
              }}
              className={cn(
                "-mb-px border-b-2 px-0.5 py-2 text-[13px] font-medium",
                tab === "signup" ? "border-brand-orange text-brand-orange" : "border-transparent text-muted-foreground"
              )}
            >
              Create account
            </button>
          </div>

          {invite && (
            <div className="mb-5 rounded-lg border border-brand-orange100 bg-brand-orangeLight px-3.5 py-3 text-[13px] text-brand-orange700">
              You&apos;ve been invited to join <span className="font-semibold">{invite.orgName}</span>.{" "}
              {tab === "signup" ? "Create your account to accept." : "Sign in to accept."}
            </div>
          )}

          <h1 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em]">
            {tab === "login" ? "Welcome back" : "Start planning"}
          </h1>
          <p className="mb-6 text-sm text-muted-foreground">
            {tab === "login"
              ? "Sign in to continue planning."
              : invite
                ? "Use the email address the invite was sent to."
                : "Free for 30 days. No credit card needed."}
          </p>

          {notice && tab === "login" && (
            <div role="status" className="mb-4 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-[13px] leading-[1.5] text-[#1E3A8A]">
              {notice}
            </div>
          )}

          <form onSubmit={submit} className="flex flex-col gap-3.5">
            {tab === "signup" && (
              <div>
                <Label htmlFor="name" className="mb-1.5 block text-[13px]">
                  First name
                </Label>
                <Input id="name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} required />
              </div>
            )}
            {tab === "signup" && !invite && (
              <div>
                <Label htmlFor="company" className="mb-1.5 block text-[13px]">
                  Company
                </Label>
                <Input id="company" autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={MAX_NAME} required />
              </div>
            )}
            <div>
              <Label htmlFor="email" className="mb-1.5 block text-[13px]">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={!!invite}
                className={cn(invite && "bg-[#F9FAFB] text-muted-foreground")}
                required
                placeholder="you@company.com"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <Label htmlFor="password" className="block text-[13px]">
                  Password
                </Label>
                {tab === "login" && (
                  <a
                    onClick={() => navigate(`/forgot-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}`)}
                    className="cursor-pointer text-[12.5px] text-brand-orange underline"
                  >
                    Forgot password?
                  </a>
                )}
              </div>
              <Input
                id="password"
                type="password"
                autoComplete={tab === "login" ? "current-password" : "new-password"}
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>

            {tab === "signup" && !invite && (
              <div className="slide-up">
                <div className="mb-2 mt-1 text-[13px] font-medium">I am planning scenarios…</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {ACCOUNT_TYPES.map((opt) => {
                    const selected = accountType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAccountType(opt.id)}
                        className={cn(
                          "rounded-[10px] text-left transition-[border,background] duration-[120ms]",
                          selected
                            ? "border-2 border-brand-orange bg-brand-orangeLight px-[11px] py-[11px]"
                            : "border border-border bg-white px-[14px] py-[12px]"
                        )}
                      >
                        <div className="mb-0.5 text-[13px] font-semibold">{opt.title}</div>
                        <div className="text-[11px] text-muted-foreground">{opt.body}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>
            )}

            <Button type="submit" variant="primary" className="mt-1.5 w-full py-[11px]" disabled={submitting}>
              {submitting ? "Please wait…" : tab === "login" ? "Sign in" : "Create account"}
            </Button>

            <div className="text-center text-[13px] text-muted-foreground">
              {tab === "login" ? (
                <>
                  Don&apos;t have an account?{" "}
                  <a
                    onClick={() => {
                      setTab("signup");
                      if (!invite) navigate("/signup");
                    }}
                    className="cursor-pointer text-brand-orange underline"
                  >
                    Sign up
                  </a>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <a
                    onClick={() => {
                      setTab("login");
                      if (!invite) navigate("/login");
                    }}
                    className="cursor-pointer text-brand-orange underline"
                  >
                    Sign in
                  </a>
                </>
              )}
            </div>
          </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
