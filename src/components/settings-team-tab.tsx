"use client";

// Settings → Team. Everyone sees the member list; owners also get Invite, pending invites
// (copy link / resend / revoke) and per-member role changes and removal. The API (team.ts +
// 0057's RLS/RPCs) enforces all of this — the UI only hides what the caller can't do.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { avatarFgFor } from "@/lib/user-display";
import { SettingsProfileCard } from "@/components/settings-profile-card";
import { canManageMembers, ORG_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, wouldLeaveNoOwner } from "@/lib/org-roles";
import type { InviteResult, PendingInvite, TeamMember } from "@/lib/actions/team";
import type { OrgRole } from "@/lib/supabase/types";

async function readError(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error || `Request failed (${res.status}).`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function SettingsTeamTab({
  projectId,
  orgRole,
  toast,
}: {
  projectId: string | null;
  orgRole: OrgRole | "";
  toast: (message: string) => void;
}) {
  const isOwner = canManageMembers(orgRole);
  const [team, setTeam] = React.useState<TeamMember[]>([]);
  const [invites, setInvites] = React.useState<PendingInvite[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<OrgRole>("editor");
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const [inviting, setInviting] = React.useState(false);
  // After a successful invite the dialog shows the link (copyable), plus a warning if the email failed.
  const [inviteResult, setInviteResult] = React.useState<InviteResult | null>(null);

  const [removeTarget, setRemoveTarget] = React.useState<TeamMember | null>(null);

  const projectIdRef = React.useRef(projectId);
  React.useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  const load = React.useCallback(
    async (id: string) => {
      try {
        const [teamRes, invitesRes] = await Promise.all([
          fetch(`/api/projects/${id}/team`),
          isOwner ? fetch(`/api/projects/${id}/team/invites`) : Promise.resolve(null),
        ]);
        if (!teamRes.ok) throw new Error(await readError(teamRes));
        const teamData: TeamMember[] = await teamRes.json();
        const inviteData: PendingInvite[] = invitesRes && invitesRes.ok ? await invitesRes.json() : [];
        if (projectIdRef.current !== id) return;
        setTeam(teamData);
        setInvites(inviteData);
      } catch (err) {
        console.error("[settings] failed to load team", err);
      }
    },
    [isOwner]
  );

  React.useEffect(() => {
    if (projectId) load(projectId);
  }, [projectId, load]);

  const closeInvite = () => {
    setInviteOpen(false);
    setInviteEmail("");
    setInviteRole("editor");
    setInviteError(null);
    setInviteResult(null);
  };

  const sendInvite = async () => {
    if (!projectId) return;
    setInviting(true);
    setInviteError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/team/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const result: InviteResult = await res.json();
      setInviteResult(result);
      await load(projectId);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Couldn't send the invite — try again.");
    } finally {
      setInviting(false);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Invite link copied.");
    } catch {
      toast("Couldn't copy — select the link and copy it manually.");
    }
  };

  const resend = async (invite: PendingInvite) => {
    if (!projectId) return;
    setBusyId(invite.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/team/invites/${invite.id}/resend`, { method: "POST" });
      if (!res.ok) throw new Error(await readError(res));
      const result: InviteResult = await res.json();
      if (result.emailSent) {
        toast(`Invite re-sent to ${invite.email}.`);
      } else {
        await copyLink(result.inviteUrl);
        toast(`Email couldn't be sent — a fresh invite link was copied instead.`);
      }
      await load(projectId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't resend — try again.");
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (invite: PendingInvite) => {
    if (!projectId) return;
    setBusyId(invite.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/team/invites/${invite.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await readError(res));
      toast(`Invite to ${invite.email} cancelled.`);
      await load(projectId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't cancel — try again.");
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = async (member: TeamMember, role: OrgRole) => {
    if (!projectId || role === member.role) return;
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/team/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error(await readError(res));
      toast(`${member.name || member.email} is now ${ROLE_LABELS[role] === "Owner" ? "an" : "a"} ${ROLE_LABELS[role]}.`);
      if (member.isCurrentUser) {
        // Your own role changed (e.g. you handed ownership over) — reload so every page picks it up.
        window.location.reload();
        return;
      }
      await load(projectId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't change the role — try again.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmRemove = async () => {
    const member = removeTarget;
    if (!projectId || !member) return;
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/team/members/${member.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await readError(res));
      setRemoveTarget(null);
      if (member.isCurrentUser) {
        // You left this workspace and now have a fresh empty one of your own.
        window.location.assign("/projects");
        return;
      }
      toast(`${member.name || member.email} was removed from the workspace.`);
      await load(projectId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't remove — try again.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      {/* Your own name; reload the member list so it shows the new name too. */}
      <SettingsProfileCard onSaved={() => projectId && load(projectId)} />

      {!isOwner && orgRole && (
        <div className="mb-3 rounded-md bg-[#F9FAFB] px-3 py-2 text-[12.5px] text-muted-foreground">
          Only workspace owners can invite people or change roles.
        </div>
      )}

      {team.map((m) => {
        const roleLocked = (role: OrgRole) => wouldLeaveNoOwner(team, m.id, role);
        const removeLocked = wouldLeaveNoOwner(team, m.id, null);
        return (
          <div key={m.id} className="flex items-center gap-3 border-b border-[#F3F4F6] py-3">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
              style={{ background: m.avatar_color, color: avatarFgFor(m.avatar_color) }}
            >
              {m.initials}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <div className="truncate text-[13.5px] font-medium">{m.name || m.email}</div>
                {m.isCurrentUser && (
                  <span className="inline-flex items-center rounded bg-brand-orangeLight px-[6px] py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-brand-orange700">
                    You
                  </span>
                )}
              </div>
              <div className="font-mono text-[11.5px] text-text-3">
                {ROLE_LABELS[m.role].toUpperCase()}
                {m.name ? ` · ${m.email}` : ""}
              </div>
            </div>
            {isOwner && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" disabled={busyId === m.id}>
                    Manage
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>Role</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={m.role} onValueChange={(v) => changeRole(m, v as OrgRole)}>
                    {ORG_ROLES.map((r) => (
                      <DropdownMenuRadioItem key={r} value={r} disabled={roleLocked(r)}>
                        <div>
                          <div>{ROLE_LABELS[r]}</div>
                          <div className="text-[11px] text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</div>
                        </div>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={removeLocked}
                    onSelect={() => setRemoveTarget(m)}
                    className="text-[#EF4444] focus:text-[#EF4444]"
                  >
                    {m.isCurrentUser ? "Leave workspace" : "Remove from workspace"}
                  </DropdownMenuItem>
                  {(removeLocked || roleLocked("editor")) && (
                    <div className="px-2 pb-1.5 pt-1 text-[11px] text-muted-foreground">A workspace needs at least one owner.</div>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        );
      })}

      {isOwner && invites.length > 0 && (
        <div className="mt-5">
          <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-text-3">Pending invites</div>
          {invites.map((inv) => (
            <div key={inv.id} className="flex items-center gap-3 border-b border-[#F3F4F6] py-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-border text-text-3">
                <Icons.Plus size={12} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px]">{inv.email}</div>
                <div className="font-mono text-[11.5px] text-text-3">
                  {ROLE_LABELS[inv.role].toUpperCase()} ·{" "}
                  {inv.expired ? <span className="text-[#B45309]">EXPIRED</span> : `EXPIRES ${formatDate(inv.expiresAt).toUpperCase()}`}
                  {inv.invitedByName ? ` · BY ${inv.invitedByName.toUpperCase()}` : ""}
                </div>
              </div>
              <Button variant="ghost" size="sm" disabled={busyId === inv.id} onClick={() => resend(inv)}>
                Resend
              </Button>
              <Button variant="ghost" size="sm" disabled={busyId === inv.id} onClick={() => revoke(inv)}>
                Cancel
              </Button>
            </div>
          ))}
        </div>
      )}

      {isOwner && (
        <Button variant="soft" size="sm" className="mt-3.5" disabled={!projectId} onClick={() => setInviteOpen(true)}>
          <Icons.Plus size={12} /> Invite member
        </Button>
      )}

      <Dialog open={inviteOpen} onOpenChange={(o) => (o ? setInviteOpen(true) : closeInvite())}>
        <DialogContent className="max-w-[460px] rounded-2xl p-6">
          <DialogTitle className="mb-4 text-lg font-semibold tracking-[-0.01em]">
            {inviteResult ? "Invite created" : "Invite a team member"}
          </DialogTitle>

          {inviteResult ? (
            <div className="flex flex-col gap-3">
              <p className="text-[13px] text-muted-foreground">
                {inviteResult.emailSent ? (
                  <>
                    We emailed an invite to <span className="font-medium text-brand-dark">{inviteResult.invite.email}</span>. You can also share
                    this link with them directly. It works once and expires in 7 days.
                  </>
                ) : (
                  <>
                    The invite was saved, but the email couldn&apos;t be sent
                    {inviteResult.emailError ? ` (${inviteResult.emailError})` : ""}. Send this link to{" "}
                    <span className="font-medium text-brand-dark">{inviteResult.invite.email}</span> yourself. It works once and expires in 7 days.
                  </>
                )}
              </p>
              <div className="flex gap-2">
                <Input readOnly value={inviteResult.inviteUrl} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[12px]" />
                <Button variant="ghost" size="sm" onClick={() => copyLink(inviteResult.inviteUrl)}>
                  Copy
                </Button>
              </div>
              <div className="mt-2 flex justify-end">
                <Button variant="primary" size="sm" onClick={closeInvite}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                sendInvite();
              }}
            >
              <div>
                <Label htmlFor="invite-email" className="mb-1.5 block text-xs">
                  Email
                </Label>
                <Input
                  id="invite-email"
                  type="email"
                  required
                  autoFocus
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                />
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Role</Label>
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as OrgRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORG_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="mt-1.5 text-[12px] text-muted-foreground">{ROLE_DESCRIPTIONS[inviteRole]}</div>
              </div>
              {inviteError && (
                <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{inviteError}</div>
              )}
              <div className="mt-1 flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={closeInvite}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={inviting || !inviteEmail.trim()}>
                  {inviting ? "Sending…" : "Send invite"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!removeTarget} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <DialogContent className="max-w-[420px] rounded-2xl p-6">
          <DialogTitle className="mb-2 text-lg font-semibold tracking-[-0.01em]">
            {removeTarget?.isCurrentUser ? "Leave this workspace?" : `Remove ${removeTarget?.name || removeTarget?.email}?`}
          </DialogTitle>
          <p className="text-[13px] text-muted-foreground">
            {removeTarget?.isCurrentUser
              ? "You'll lose access to this workspace's projects and get a new, empty workspace of your own."
              : "They'll lose access to this workspace's projects right away and get a new, empty workspace of their own. You can invite them again later."}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="border-[#EF4444] bg-[#EF4444] hover:border-[#DC2626] hover:bg-[#DC2626]"
              disabled={!!removeTarget && busyId === removeTarget.id}
              onClick={confirmRemove}
            >
              {removeTarget?.isCurrentUser ? "Leave" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
