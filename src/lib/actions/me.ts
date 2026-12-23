"use server";

// GET /me — the authenticated user's own display-ready profile. The single place that turns
// a session into { id, name, email, role, initials, avatar_color } — reused by the store's own
// currentUser hydration (store.tsx's hydrateFromSession, via a fetch to the route below)
// rather than that hydration querying `profiles` directly itself, so there's exactly one
// source of truth for this derivation.
import { createClient } from "@/lib/supabase/server";
import { initialsFor, avatarColorFor } from "@/lib/user-display";
import type { OrgRole } from "@/lib/supabase/types";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: OrgRole;
  initials: string;
  avatar_color: string;
  // Effective role in the org currently in scope — same as `role`, except a super admin inside
  // view-as acts as an owner of the viewed org (mirrors public.current_org_role(), 0057).
  orgRole: OrgRole;
  isSuperAdmin: boolean;
  // Set only while a super admin is viewing someone else's org.
  viewingOrg: { id: string; name: string } | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, name, email, role, is_super_admin, viewing_org_id")
    .eq("id", user.id)
    .single();
  if (error) throw error;

  let viewingOrg: CurrentUser["viewingOrg"] = null;
  if (profile.is_super_admin && profile.viewing_org_id) {
    const { data: org } = await supabase.from("orgs").select("id, name").eq("id", profile.viewing_org_id).maybeSingle();
    // The org could have been deleted mid-session; fall back to "not viewing" rather than a raw id.
    if (org) viewingOrg = { id: org.id, name: org.name };
  }

  return {
    id: profile.id,
    name: profile.name ?? "",
    email: profile.email,
    role: profile.role,
    initials: initialsFor(profile.name, profile.email),
    avatar_color: avatarColorFor(profile.id),
    orgRole: viewingOrg ? "owner" : profile.role,
    isSuperAdmin: profile.is_super_admin,
    viewingOrg,
  };
}
