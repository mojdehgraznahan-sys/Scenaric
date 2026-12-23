"use server";

// The invitee's side of org invites (/invite/[token]). The preview is anon-callable (the person
// may not have an account yet); accepting requires a session. Both go through 0057's
// security-definer RPCs, which look the invite up by sha256(token) only.
import { createClient } from "@/lib/supabase/server";
import { membershipErrorMessage } from "@/lib/org-roles";
import { ForbiddenError, ValidationError } from "@/lib/ai/errors";
import type { OrgRole } from "@/lib/supabase/types";

export interface InvitePreview {
  orgName: string;
  inviterName: string | null;
  email: string;
  role: OrgRole;
  status: "valid" | "revoked" | "accepted" | "expired";
}

export async function getInvitePreview(token: string): Promise<InvitePreview | null> {
  if (!token) return null;
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_invite_preview", { p_token: token });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return { orgName: row.org_name, inviterName: row.inviter_name, email: row.email, role: row.role, status: row.status };
}

export async function acceptInvite(token: string): Promise<{ orgId: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) {
    const message = membershipErrorMessage(error);
    if (!message) throw error;
    if (error.message === "not_authenticated" || error.message === "invite_email_mismatch") throw new ForbiddenError(message);
    throw new ValidationError(message);
  }
  return { orgId: data };
}
