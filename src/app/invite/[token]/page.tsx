"use client";

// /invite/[token] — public landing page for an org invite (0057). Shows who invited whom to what,
// then either signs the person up / in (AuthForm in invite mode) or, once signed in, asks them
// to confirm joining. Signing up from here joins the org directly in the signup trigger, so the
// confirm step is only for people who already had an account.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { AuthForm } from "@/components/auth-form";
import { useStore } from "@/lib/store";
import { ROLE_LABELS } from "@/lib/org-roles";
import type { InvitePreview } from "@/lib/actions/invites";

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F5F5] p-6">
      <div className="w-full max-w-[440px] rounded-2xl border border-border bg-white p-7 shadow-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <Icons.Logo size={22} />
          <span className="text-sm font-semibold">Scenaric.ai</span>
        </div>
        {children}
      </div>
    </div>
  );
}

const STATUS_MESSAGES: Record<Exclude<InvitePreview["status"], "valid">, { title: string; body: string }> = {
  accepted: { title: "Invite already used", body: "This invite has already been accepted. Sign in to open the workspace." },
  expired: { title: "Invite expired", body: "This invite link has expired. Ask the workspace owner to send you a new one." },
  revoked: { title: "Invite cancelled", body: "The workspace owner cancelled this invite. Ask them to send a new one if you still need access." },
};

export default function InvitePage({ params }: { params: { token: string } }) {
  const store = useStore();
  const token = params.token;
  const [preview, setPreview] = React.useState<InvitePreview | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [accepting, setAccepting] = React.useState(false);
  const [acceptError, setAcceptError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/invites/${encodeURIComponent(token)}`);
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error || "This invite link isn't valid.");
        if (!cancelled) setPreview(body as InvitePreview);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "This invite link isn't valid.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const accept = async () => {
    setAccepting(true);
    setAcceptError(null);
    try {
      const res = await fetch(`/api/invites/${encodeURIComponent(token)}/accept`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Couldn't accept the invite — try again.");
      // Full reload: the user's org changed, so every cached project/user value must be refetched.
      window.location.assign("/projects");
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : "Couldn't accept the invite — try again.");
      setAccepting(false);
    }
  };

  if (loadError) {
    return (
      <Card>
        <h1 className="mb-2 text-xl font-semibold tracking-[-0.01em]">Invite not found</h1>
        <p className="text-sm text-muted-foreground">{loadError} Check that you opened the full link from the email.</p>
      </Card>
    );
  }

  if (!preview || store.authLoading) {
    return (
      <Card>
        <p className="text-sm text-muted-foreground">Loading invite…</p>
      </Card>
    );
  }

  if (preview.status !== "valid") {
    const msg = STATUS_MESSAGES[preview.status];
    return (
      <Card>
        <h1 className="mb-2 text-xl font-semibold tracking-[-0.01em]">{msg.title}</h1>
        <p className="mb-5 text-sm text-muted-foreground">{msg.body}</p>
        <Button variant="ghost" size="sm" onClick={() => window.location.assign(store.authed ? "/projects" : "/login")}>
          {store.authed ? "Go to your projects" : "Sign in"}
        </Button>
      </Card>
    );
  }

  if (!store.authed) {
    return <AuthForm mode="signup" invite={{ token, email: preview.email, orgName: preview.orgName }} />;
  }

  const roleLabel = ROLE_LABELS[preview.role];
  const signedInAs = store.user.email;

  if (signedInAs && signedInAs.toLowerCase() !== preview.email.toLowerCase()) {
    return (
      <Card>
        <h1 className="mb-2 text-xl font-semibold tracking-[-0.01em]">Wrong account</h1>
        <p className="mb-5 text-sm text-muted-foreground">
          This invite was sent to <span className="font-medium text-brand-dark">{preview.email}</span>, but you&apos;re signed in as{" "}
          <span className="font-medium text-brand-dark">{signedInAs}</span>. Sign out, then open the link again.
        </p>
        <Button variant="primary" size="sm" onClick={() => store.signOut()}>
          Sign out
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h1 className="mb-2 text-xl font-semibold tracking-[-0.01em]">Join {preview.orgName}</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        {preview.inviterName ? `${preview.inviterName} invited you` : "You've been invited"} to join{" "}
        <span className="font-medium text-brand-dark">{preview.orgName}</span> as {roleLabel === "Owner" ? "an" : "a"}{" "}
        <span className="font-medium text-brand-dark">{roleLabel}</span>.
      </p>
      <div className="mb-5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-[13px] text-[#92400E]">
        You can belong to one workspace at a time. After joining, you&apos;ll no longer see the projects in your current workspace.
      </div>
      {acceptError && (
        <div className="mb-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{acceptError}</div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={accepting} onClick={() => window.location.assign("/projects")}>
          Not now
        </Button>
        <Button variant="primary" size="sm" disabled={accepting} onClick={accept}>
          {accepting ? "Joining…" : `Join ${preview.orgName}`}
        </Button>
      </div>
    </Card>
  );
}
