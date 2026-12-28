"use server";

// GET /me — the authenticated user's own display-ready profile. The single place that turns
// a session into { id, name, email, role, initials, avatar_color } — reused by the store's own
// currentUser hydration (store.tsx's hydrateFromSession, via a fetch to the route below)
// rather than that hydration querying `profiles` directly itself, so there's exactly one
// source of truth for this derivation.
import { createClient } from "@/lib/supabase/server";
import { initialsFor, avatarColorFor } from "@/lib/user-display";
import type { OrgRole } from "@/lib/supabase/types";
import { ValidationError } from "@/lib/ai/errors";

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
  // The workspace's company (its name, from sign-up since 0076). Null when the workspace still
  // has the old default "{name}'s workspace", which isn't a company.
  company: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, name, email, role, is_super_admin, viewing_org_id, org_id")
    .eq("id", user.id)
    .single();
  if (error) throw error;

  let viewingOrg: CurrentUser["viewingOrg"] = null;
  if (profile.is_super_admin && profile.viewing_org_id) {
    const { data: org } = await supabase.from("orgs").select("id, name").eq("id", profile.viewing_org_id).maybeSingle();
    // The org could have been deleted mid-session; fall back to "not viewing" rather than a raw id.
    if (org) viewingOrg = { id: org.id, name: org.name };
  }

  const { data: ownOrg } = await supabase.from("orgs").select("name").eq("id", profile.org_id).maybeSingle();
  const orgName = ownOrg?.name?.trim() ?? "";
  const company = orgName && !orgName.endsWith("'s workspace") ? orgName : null;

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
    company,
  };
}

// Same limit the profile form checks (settings-profile-card.tsx).
const MAX_PROFILE_NAME = 80;

/** Settings › Team › Your profile. Anyone, viewers included, may change their own name. */
export async function updateMyName(rawName: string): Promise<CurrentUser> {
  const name = (rawName ?? "").trim();
  if (!name) throw new ValidationError("Enter your name.");
  if (name.length > MAX_PROFILE_NAME) throw new ValidationError(`Keep your name under ${MAX_PROFILE_NAME} characters.`);

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { error } = await supabase.from("profiles").update({ name }).eq("id", user.id);
  if (error) throw error;

  const me = await getCurrentUser();
  if (!me) throw new Error("Not authenticated");
  return me;
}

/**
 * Where to go after signing in: onboarding when the workspace has no projects yet (a new user's
 * first project is made there), otherwise Projects, which also resumes an unfinished setup via
 * its "Finish setup" card. View-only members can't create projects, so they always go to Projects.
 */
export async function getPostSignInPath(): Promise<"/onboarding" | "/projects"> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/projects";

  // Count only this workspace's projects: the shared read-only sample (0077) is readable by
  // everyone, and must not stop a brand-new user from going to onboarding.
  const { data: sampleId } = await supabase.rpc("sample_project_id");
  let projects = supabase.from("projects").select("id", { count: "exact", head: true });
  if (sampleId) projects = projects.neq("id", sampleId);
  const [{ data: role }, { count, error }] = await Promise.all([supabase.rpc("current_org_role"), projects]);
  if (error) return "/projects";
  return role !== "viewer" && (count ?? 0) === 0 ? "/onboarding" : "/projects";
}
