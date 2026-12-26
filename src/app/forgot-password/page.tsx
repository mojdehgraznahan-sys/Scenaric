"use client";

// "Forgot password?" — asks for an email and sends a reset link. The reply is the same whether
// or not an account exists, so the page never reveals who has one.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell, EmailHelp } from "@/components/auth-shell";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";

const RESEND_COOLDOWN_S = 60;

export default function ForgotPasswordPage() {
  const store = useStore();
  const navigate = useNavigate();
  const [email, setEmail] = React.useState("");
  const [expired, setExpired] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(0);

  // ?email= prefills the box (from the sign-in page); ?expired=1 means a reset link didn't work.
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setEmail(q.get("email") ?? "");
    setExpired(q.get("expired") === "1");
  }, []);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const address = email.trim();
    if (!address || cooldown > 0) return;
    setSending(true);
    setError(null);
    const { error: sendError } = await store.requestPasswordReset(address);
    setSending(false);
    if (sendError) {
      // Usually Supabase's own limit on how often a link can be requested.
      setError(/security|seconds|rate/i.test(sendError) ? "Please wait a minute before asking for another link." : sendError);
      return;
    }
    setSentTo(address);
    setCooldown(RESEND_COOLDOWN_S);
  };

  return (
    <AuthShell label="Forgot password">
      {sentTo ? (
        <div className="flex flex-col gap-2">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Check your email</h1>
          <p className="text-sm text-muted-foreground">
            If there&apos;s an account for <span className="font-medium text-brand-dark">{sentTo}</span>, we&apos;ve sent a link to reset its
            password. The email is titled &quot;Reset your Scenaric password&quot;.
          </p>
          <div className="mt-2 text-[13px] font-medium text-brand-dark">Can&apos;t find it?</div>
          <EmailHelp />
          {error && <div className="mt-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" disabled={sending || cooldown > 0} onClick={() => send()}>
              {sending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSentTo(null)}>
              Use a different email
            </Button>
          </div>
          <button onClick={() => navigate("/login")} className="mt-3 cursor-pointer self-start text-[13px] text-brand-orange underline">
            Back to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={send} className="flex flex-col gap-3.5">
          <div>
            <h1 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em]">Reset your password</h1>
            <p className="text-sm text-muted-foreground">Enter your account&apos;s email and we&apos;ll send you a link to choose a new password.</p>
          </div>
          {expired && (
            <div role="status" className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[13px] leading-[1.5] text-[#92400E]">
              That reset link has expired or was already used. Ask for a new one below.
            </div>
          )}
          <div>
            <Label htmlFor="email" className="mb-1.5 block text-[13px]">
              Email
            </Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.com" />
          </div>
          {error && <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>}
          <Button type="submit" variant="primary" className="mt-1.5 w-full py-[11px]" disabled={sending || !email.trim()}>
            {sending ? "Sending…" : "Send reset link"}
          </Button>
          <button type="button" onClick={() => navigate("/login")} className="cursor-pointer text-center text-[13px] text-brand-orange underline">
            Back to sign in
          </button>
        </form>
      )}
    </AuthShell>
  );
}
