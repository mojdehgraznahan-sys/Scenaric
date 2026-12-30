"use client";

// Settings › Team › Your profile: the signed-in user's own name (and email, read-only). Anyone can
// change their own name, view-only members included; the database allows only that column.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useStore } from "@/lib/store";
import { updateMyName } from "@/lib/actions/me";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "@/lib/auth/password";
import { FieldError } from "@/components/ui/notice";

const MAX_NAME = 80; // same limit as updateMyName (me.ts)

export function SettingsProfileCard({ onSaved }: { onSaved?: () => void }) {
  const store = useStore();
  const saved = store.user.name || "";
  const [name, setName] = React.useState(saved);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Follow the stored name when it loads or changes elsewhere, unless the user is mid-edit.
  const lastSaved = React.useRef(saved);
  React.useEffect(() => {
    setName((current) => (current === lastSaved.current ? saved : current));
    lastSaved.current = saved;
  }, [saved]);

  const trimmed = name.trim();
  const changed = trimmed !== saved;
  const invalid = !trimmed ? "Enter your name." : trimmed.length > MAX_NAME ? `Keep your name under ${MAX_NAME} characters.` : null;

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!changed || invalid) return;
    setSaving(true);
    setMessage(null);
    try {
      await updateMyName(trimmed);
      await store.refreshUser();
      setName(trimmed);
      setMessage({ kind: "ok", text: "Saved." });
      onSaved?.();
    } catch (err) {
      console.error("[settings] failed to save name", err);
      setMessage({ kind: "error", text: "Couldn't save your name. Try again." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <form onSubmit={save} className="mb-3 rounded-[10px] border border-border bg-white p-4">
      <div className="mb-3 text-sm font-semibold text-brand-dark">Your profile</div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 max-[640px]:grid-cols-1">
        <div>
          <Label htmlFor="profile-name" className="mb-1.5 block text-ui">
            Name
          </Label>
          <Input
            id="profile-name"
            autoComplete="name"
            value={name}
            maxLength={MAX_NAME}
            placeholder="Your name"
            onChange={(e) => {
              setName(e.target.value);
              setMessage(null);
            }}
          />
        </div>
        <div>
          <Label htmlFor="profile-email" className="mb-1.5 block text-ui">
            Email
          </Label>
          <Input id="profile-email" value={store.user.email} readOnly className="bg-subtle text-muted-foreground" />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button type="submit" variant="primary" size="sm" disabled={!changed || !!invalid || saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {changed && invalid && <FieldError className="mt-0">{invalid}</FieldError>}
        {message && <span className={message.kind === "ok" ? "text-[12px] text-success-strong" : "text-[12px] text-danger"}>{message.text}</span>}
        {!saved && !changed && <span className="text-[12px] text-muted-foreground">Add your name so your team sees it instead of your email.</span>}
      </div>
    </form>
    <PasswordCard />
    </>
  );
}

// Change password, for someone already signed in. Signed-out users use "Forgot password?" instead.
function PasswordCard() {
  const store = useStore();
  const [open, setOpen] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const problem = newPasswordProblem(password, confirm);

  const close = () => {
    setOpen(false);
    setPassword("");
    setConfirm("");
    setTouched(false);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    setSaving(true);
    setMessage(null);
    const { error } = await store.updatePassword(password);
    setSaving(false);
    if (error) {
      // Supabase's "Secure password change" setting can ask for a recent sign-in first.
      setMessage({
        kind: "error",
        text: /reauthenticat|recent/i.test(error) ? "For security, sign out and use \u201cForgot password?\u201d on the sign-in page to set a new one." : error,
      });
      return;
    }
    close();
    setMessage({ kind: "ok", text: "Password changed." });
  };

  return (
    <div className="mb-5 rounded-[10px] border border-border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-brand-dark">Password</div>
        {!open && (
          <Button variant="ghost" size="sm" onClick={() => { setOpen(true); setMessage(null); }}>
            Change password
          </Button>
        )}
      </div>
      {open && (
        <form onSubmit={save} className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 max-[640px]:grid-cols-1">
            <div>
              <Label htmlFor="profile-new-password" className="mb-1.5 block text-ui">
                New password
              </Label>
              <Input id="profile-new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="profile-confirm-password" className="mb-1.5 block text-ui">
                Confirm new password
              </Label>
              <Input id="profile-confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
          </div>
          <div className="text-[12px] text-muted-foreground">At least {MIN_PASSWORD_LENGTH} characters.</div>
          {touched && problem && <FieldError className="mt-0">{problem}</FieldError>}
          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save password"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {message && <div className={message.kind === "ok" ? "mt-2 text-[12px] text-success-strong" : "mt-2 text-[12px] text-danger"}>{message.text}</div>}
    </div>
  );
}
