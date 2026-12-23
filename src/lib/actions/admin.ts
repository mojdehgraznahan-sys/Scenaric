"use server";

// Super admin console (/admin) and view-as. Both RPCs (0057) refuse anyone whose profile isn't
// is_super_admin, so these wrappers only translate that refusal into a 403.
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, NotFoundError } from "@/lib/ai/errors";
import type { Database } from "@/lib/supabase/types";

export type AdminOrgRow = Database["public"]["Functions"]["admin_list_orgs"]["Returns"][number];

function rethrowAdminError(err: { message?: string }): never {
  if (err.message === "forbidden") throw new ForbiddenError("Super admin access required.");
  if (err.message === "org_not_found") throw new NotFoundError("That workspace no longer exists.");
  throw err;
}

export async function listOrgsForAdmin(): Promise<AdminOrgRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("admin_list_orgs");
  if (error) rethrowAdminError(error);
  return data ?? [];
}

// orgId = null exits view-as and returns the super admin to their own org.
export async function setViewingOrg(orgId: string | null): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("admin_set_viewing_org", { p_org_id: orgId });
  if (error) rethrowAdminError(error);
}
