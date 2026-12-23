"use server";

// Settings → Team tab: the org's members, pending invites, and owner-only member management.
// "Team" = every profile in the project's org — there is no per-project membership; a project
// id is only the handle the Settings page already has, resolved to its org here. Every query
// below runs as the signed-in user, so RLS (0003 + 0057) is the real gate; the explicit owner
// checks only give a clear message before the database would refuse anyway.
import { createClient } from "@/lib/supabase/server";
import { initialsFor, avatarColorFor } from "@/lib/user-display";
import { escapeHtml, getFromAddress, getResendClient, requestOrigin } from "@/lib/email";
import { generateInviteToken, hashInviteToken, inviteExpiry } from "@/lib/invite-token";
import { isOrgRole, membershipErrorMessage, normalizeInviteEmail, ROLE_LABELS } from "@/lib/org-roles";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/ai/errors";
import type { OrgRole } from "@/lib/supabase/types";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: OrgRole;
  initials: string;
  avatar_color: string;
  isCurrentUser: boolean;
}

export interface PendingInvite {
  id: string;
  email: string;
  role: OrgRole;
  invitedByName: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

export interface InviteResult {
  invite: PendingInvite;
  // The raw link is returned to the owner who created it, so they can share it by hand if the
  // email doesn't arrive. It's never stored (only its hash is) and never shown again.
  inviteUrl: string;
  emailSent: boolean;
  emailError: string | null;
}

type ServerClient = ReturnType<typeof createClient>;

async function orgIdForProject(supabase: ServerClient, projectId: string): Promise<string> {
  const { data, error } = await supabase.from("projects").select("org_id").eq("id", projectId).maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError("Project not found.");
  return data.org_id;
}

async function requireOwner(supabase: ServerClient): Promise<void> {
  const { data, error } = await supabase.rpc("current_org_role");
  if (error) throw error;
  if (data !== "owner") throw new ForbiddenError("Only workspace owners can manage members and invites.");
}

// RPC `raise exception 'code'` → app error with a readable message (403 for 'forbidden', else 400).
function rethrowMembershipError(err: unknown): never {
  const message = membershipErrorMessage(err);
  if (message) {
    if ((err as { message?: string }).message === "forbidden") throw new ForbiddenError(message);
    throw new ValidationError(message);
  }
  throw err;
}

export async function listProjectTeam(projectId: string): Promise<TeamMember[]> {
  const supabase = createClient();
  const orgId = await orgIdForProject(supabase, projectId);

  const [{ data: members, error: membersError }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("id, name, email, role").eq("org_id", orgId).order("created_at", { ascending: true }),
    supabase.auth.getUser(),
  ]);
  if (membersError) throw membersError;

  const currentUserId = auth.user?.id ?? null;

  // Natural signup order, never force-sorted to put the caller first — isCurrentUser is just a
  // flag the UI uses to badge whichever row it actually is.
  return members.map((m) => ({
    id: m.id,
    name: m.name ?? "",
    email: m.email,
    role: m.role,
    initials: initialsFor(m.name, m.email),
    avatar_color: avatarColorFor(m.id),
    isCurrentUser: m.id === currentUserId,
  }));
}

// Owners only see rows here (org_invites RLS); everyone else gets an empty list.
export async function listPendingInvites(projectId: string): Promise<PendingInvite[]> {
  const supabase = createClient();
  const orgId = await orgIdForProject(supabase, projectId);

  const { data: invites, error } = await supabase
    .from("org_invites")
    .select("id, email, role, invited_by, created_at, expires_at")
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (invites.length === 0) return [];

  const inviterIds = Array.from(new Set(invites.map((i) => i.invited_by).filter((id): id is string => !!id)));
  const inviterNames = new Map<string, string>();
  if (inviterIds.length > 0) {
    const { data: inviters } = await supabase.from("profiles").select("id, name, email").in("id", inviterIds);
    for (const p of inviters ?? []) inviterNames.set(p.id, p.name || p.email);
  }

  const now = Date.now();
  return invites.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    // An inviter who has since left the org isn't visible to us — show nothing, never their id.
    invitedByName: i.invited_by ? (inviterNames.get(i.invited_by) ?? null) : null,
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at).getTime() <= now,
  }));
}

function renderMemberInviteHtml(inviterName: string, orgName: string, role: OrgRole, inviteUrl: string): string {
  return `
    <p>Hi,</p>
    <p>${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(orgName)}</strong> on Scenaric as
    ${role === "owner" ? "an" : "a"} <strong>${ROLE_LABELS[role]}</strong>.</p>
    <p><a href="${escapeHtml(inviteUrl)}">Accept the invitation</a></p>
    <p style="color:#6B7280;font-size:12px">This link expires in 7 days. If you weren't expecting it, you can ignore this email.</p>
  `;
}

async function sendInviteEmail(
  supabase: ServerClient,
  orgId: string,
  email: string,
  role: OrgRole,
  inviteUrl: string
): Promise<{ emailSent: boolean; emailError: string | null }> {
  try {
    const [{ data: org }, { data: auth }] = await Promise.all([
      supabase.from("orgs").select("name").eq("id", orgId).single(),
      supabase.auth.getUser(),
    ]);
    let inviterName = "A teammate";
    if (auth.user?.id) {
      const { data: me } = await supabase.from("profiles").select("name, email").eq("id", auth.user.id).single();
      if (me) inviterName = me.name || me.email;
    }
    const orgName = org?.name ?? "a Scenaric workspace";

    const resend = getResendClient("member invites");
    const { error } = await resend.emails.send({
      from: getFromAddress("member invites"),
      to: email,
      replyTo: auth.user?.email,
      subject: `${inviterName} invited you to ${orgName} on Scenaric`,
      html: renderMemberInviteHtml(inviterName, orgName, role, inviteUrl),
    });
    if (error) throw new Error(error.message);
    return { emailSent: true, emailError: null };
  } catch (err) {
    // The invite itself is saved; the owner can copy the link or press Resend.
    console.error("[team] invite email failed", err);
    return { emailSent: false, emailError: err instanceof Error ? err.message : "Email could not be sent." };
  }
}

export async function inviteMember(projectId: string, input: { email: string; role: string }): Promise<InviteResult> {
  const supabase = createClient();
  const email = normalizeInviteEmail(input.email ?? "");
  if (!email) throw new ValidationError("Enter a valid email address.");
  if (!isOrgRole(input.role)) throw new ValidationError("Choose a role: Owner, Editor or Viewer.");
  const role = input.role;

  await requireOwner(supabase);
  const orgId = await orgIdForProject(supabase, projectId);

  // Compared in JS, lowercased: profile emails keep the casing typed at signup, and ilike would
  // treat "_" in an address as a wildcard.
  const { data: memberEmails, error: memberError } = await supabase.from("profiles").select("email").eq("org_id", orgId);
  if (memberError) throw memberError;
  if (memberEmails.some((m) => m.email.toLowerCase() === email)) throw new ValidationError(`${email} is already a member of this workspace.`);

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = inviteExpiry();
  const { data: auth } = await supabase.auth.getUser();

  // One open invite per email per org (0057's partial unique index): re-inviting rotates the
  // existing row's token, role and expiry instead of stacking duplicates.
  const { data: open, error: openError } = await supabase
    .from("org_invites")
    .select("id")
    .eq("org_id", orgId)
    .eq("email", email)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .maybeSingle();
  if (openError) throw openError;

  const select = "id, email, role, invited_by, created_at, expires_at";
  const { data: row, error: writeError } = open
    ? await supabase.from("org_invites").update({ role, token_hash: tokenHash, expires_at: expiresAt }).eq("id", open.id).select(select).single()
    : await supabase
        .from("org_invites")
        .insert({ org_id: orgId, email, role, token_hash: tokenHash, expires_at: expiresAt, invited_by: auth.user?.id ?? null })
        .select(select)
        .single();
  if (writeError) throw writeError;

  const inviteUrl = `${requestOrigin()}/invite/${token}`;
  const delivery = await sendInviteEmail(supabase, orgId, email, role, inviteUrl);

  return {
    invite: {
      id: row.id,
      email: row.email,
      role: row.role,
      invitedByName: null,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      expired: false,
    },
    inviteUrl,
    ...delivery,
  };
}

// Rotates the token (the old link stops working), extends the expiry, and emails again.
export async function resendInvite(projectId: string, inviteId: string): Promise<InviteResult> {
  const supabase = createClient();
  await requireOwner(supabase);
  const orgId = await orgIdForProject(supabase, projectId);

  const token = generateInviteToken();
  const { data: row, error } = await supabase
    .from("org_invites")
    .update({ token_hash: hashInviteToken(token), expires_at: inviteExpiry() })
    .eq("id", inviteId)
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id, email, role, invited_by, created_at, expires_at")
    .maybeSingle();
  if (error) throw error;
  if (!row) throw new NotFoundError("That invite is no longer pending.");

  const inviteUrl = `${requestOrigin()}/invite/${token}`;
  const delivery = await sendInviteEmail(supabase, orgId, row.email, row.role, inviteUrl);

  return {
    invite: {
      id: row.id,
      email: row.email,
      role: row.role,
      invitedByName: null,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      expired: false,
    },
    inviteUrl,
    ...delivery,
  };
}

export async function revokeInvite(projectId: string, inviteId: string): Promise<void> {
  const supabase = createClient();
  await requireOwner(supabase);
  const orgId = await orgIdForProject(supabase, projectId);

  const { data, error } = await supabase
    .from("org_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError("That invite is no longer pending.");
}

export async function changeMemberRole(projectId: string, userId: string, role: string): Promise<void> {
  if (!isOrgRole(role)) throw new ValidationError("Choose a role: Owner, Editor or Viewer.");
  const supabase = createClient();
  // Resolving the project first keeps the call scoped to an org the caller can actually see;
  // the RPC itself works on current_org_id().
  await orgIdForProject(supabase, projectId);
  const { error } = await supabase.rpc("change_member_role", { p_user_id: userId, p_role: role });
  if (error) rethrowMembershipError(error);
}

export async function removeMember(projectId: string, userId: string): Promise<void> {
  const supabase = createClient();
  await orgIdForProject(supabase, projectId);
  const { error } = await supabase.rpc("remove_member", { p_user_id: userId });
  if (error) rethrowMembershipError(error);
}
