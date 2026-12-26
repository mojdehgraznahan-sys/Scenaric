"use client";

// "Set a new password" — reached from a reset email (/auth/confirm, or /auth/callback for links
// sent before the email template changed), which signs the person in for this purpose. Without a
// session the link didn't work, so this says so and offers a new one.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth-shell";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { getPostSignInPath } from "@/lib/actions/me";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "@/lib/auth/password";

export default function ResetPasswordPage() {
  const store = useStore();
  const navigate = useNavigate();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const problem = newPasswordProblem(password, confirm);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    setSaving(true);
    setError(null);
    // Other devices signed in to this account are signed out: the old password may have leaked.
    const { error: saveError } = await store.updatePassword(password, { signOutOtherDevices: true });
    setSaving(false);
    if (saveError) {
      setError(saveError);
      return;
    }
    setDone(true);
  };

  const carryOn = async () => navigate(await getPostSignInPath().catch(() => "/projects" as const));

  let body: React.ReactNode;
  if (store.authLoading) {
    body = <p className="text-sm text-muted-foreground">Checking your link…</p>;
  } else if (!store.authed && !done) {
    body = (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">This link has expired</h1>
        <p className="text-sm text-muted-foreground">Reset links work once and for a limited time. Ask for a new one and use it soon after it arrives.</p>
        <Button variant="primary" className="mt-2 self-start" onClick={() => navigate("/forgot-password")}>
          Send a new link
        </Button>
      </div>
    );
  } else if (done) {
    body = (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Password updated</h1>
        <p className="text-sm text-muted-foreground">You&apos;re signed in with your new password. Any other devices using this account have been signed out.</p>
        <Button variant="primary" className="mt-2 self-start" onClick={carryOn}>
          Continue
        </Button>
      </div>
    );
  } else {
    body = (
      <form onSubmit={save} className="flex flex-col gap-3.5">
        <div>
          <h1 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em]">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">
            For <span className="font-medium text-brand-dark">{store.user.email}</span>. At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>
        <div>
          <Label htmlFor="new-password" className="mb-1.5 block text-[13px]">
            New password
          </Label>
          <Input
            id="new-password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={MIN_PASSWORD_LENGTH}
          />
        </div>
        <div>
          <Label htmlFor="confirm-password" className="mb-1.5 block text-[13px]">
            Confirm new password
          </Label>
          <Input
            id="confirm-password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
        </label>
        {touched && problem && <div className="text-[13px] text-[#B91C1C]">{problem}</div>}
        {error && <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>}
        <Button type="submit" variant="primary" className="mt-1.5 w-full py-[11px]" disabled={saving}>
          {saving ? "Saving…" : "Save new password"}
        </Button>
      </form>
    );
  }

  return <AuthShell label="Reset password">{body}</AuthShell>;
}
