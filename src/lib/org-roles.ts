// Org roles (0057_roles_invites_super_admin.sql) — pure helpers shared by server actions and UI.
// The database is the real gate (RLS + security-definer RPCs); these only shape what the UI
// offers and turn RPC exception codes into readable messages.
import type { OrgRole } from "@/lib/supabase/types";

// Total methodology steps counted by compute_steps_complete (0062_step_status_per_step.sql) —
// the denominator for the admin console's per-project progress.
export { TOTAL_STEPS as TOTAL_PROJECT_STEPS } from "@/lib/step-tracker";

export const ORG_ROLES: readonly OrgRole[] = ["owner", "editor", "viewer"] as const;

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  owner: "Manages members and invites, and can edit everything.",
  editor: "Can create and edit projects.",
  viewer: "Can view projects but not change them.",
};

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === "string" && (ORG_ROLES as readonly string[]).includes(value);
}

export function canWrite(role: OrgRole | "" | null | undefined): boolean {
  return role === "owner" || role === "editor";
}

export function canManageMembers(role: OrgRole | "" | null | undefined): boolean {
  return role === "owner";
}

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Invites are matched against the signup / login email case-insensitively; stored lowercased.
export function normalizeInviteEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return EMAIL_FORMAT.test(email) ? email : null;
}

// True when changing `targetId` to `newRole` (or removing them, newRole = null) would leave the
// org with no owner — mirrors the 'last_owner' guard in change_member_role / remove_member so the
// UI can disable the option up front instead of waiting for the RPC to refuse.
export function wouldLeaveNoOwner(members: { id: string; role: OrgRole }[], targetId: string, newRole: OrgRole | null): boolean {
  const target = members.find((m) => m.id === targetId);
  if (!target || target.role !== "owner" || newRole === "owner") return false;
  return !members.some((m) => m.id !== targetId && m.role === "owner");
}

// Exception codes raised by 0057's RPCs → messages safe to show the user.
const MEMBERSHIP_ERROR_MESSAGES: Record<string, string> = {
  forbidden: "Only workspace owners can do that.",
  invalid_role: "That isn't a valid role.",
  member_not_found: "That person isn't a member of this workspace.",
  last_owner: "A workspace needs at least one owner. Make someone else an owner first.",
  last_owner_of_team:
    "You're the only owner of a workspace that still has other members. Make someone else an owner there before joining another workspace.",
  not_authenticated: "Please sign in first.",
  invite_not_found: "This invite link isn't valid.",
  invite_revoked: "This invite was cancelled by the workspace owner.",
  invite_already_used: "This invite has already been used.",
  invite_expired: "This invite has expired. Ask the workspace owner to send a new one.",
  invite_email_mismatch: "This invite was sent to a different email address than the one you're signed in with.",
  org_not_found: "That workspace no longer exists.",
};

// Postgres `raise exception 'code'` arrives as { message: 'code' } on the PostgREST error.
export function membershipErrorMessage(err: unknown): string | null {
  const message = typeof err === "object" && err !== null ? (err as { message?: unknown }).message : undefined;
  if (typeof message !== "string") return null;
  return MEMBERSHIP_ERROR_MESSAGES[message.trim()] ?? null;
}
