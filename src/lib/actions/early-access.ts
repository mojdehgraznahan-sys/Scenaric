"use server";

// Landing page "Request early access" (2026-12-27) and its list in Admin. The form is public, so
// the insert runs on the server with the service-role client and the table has no public write
// policy (0073). Asking again with the same email updates that request rather than adding one.
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError } from "@/lib/ai/errors";
import type { Database } from "@/lib/supabase/types";

export type EarlyAccessRow = Database["public"]["Tables"]["early_access_requests"]["Row"];

const RequestSchema = z.object({
  name: z.string().trim().min(1, "Please add your name.").max(120),
  email: z.string().trim().toLowerCase().email("Please check your email address.").max(200),
  company: z.string().trim().max(160).optional().default(""),
  role: z.string().trim().max(120).optional().default(""),
  message: z.string().trim().max(2000).optional().default(""),
  // Honeypot: a hidden field people never see. Bots that fill it are quietly ignored.
  website: z.string().optional().default(""),
});

export type EarlyAccessResult = { ok: true } | { ok: false; error: string };

export async function requestEarlyAccess(input: Record<string, string>): Promise<EarlyAccessResult> {
  const parsed = RequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  if (v.website) return { ok: true };

  // Emails are stored lower-cased (the schema lower-cases them), so an exact match finds a repeat.
  // Not ilike: "_" in an address would act as a wildcard.
  const supabase = createAdminClient();
  const row = { name: v.name, email: v.email, company: v.company || null, role: v.role || null, message: v.message || null };
  const { data: existing, error: findError } = await supabase.from("early_access_requests").select("id").eq("email", v.email).maybeSingle();
  if (findError) {
    console.error("[early-access] lookup failed", findError);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  const { error } = existing
    ? await supabase.from("early_access_requests").update({ ...row, updated_at: new Date().toISOString() }).eq("id", existing.id)
    : await supabase.from("early_access_requests").insert(row);
  if (error) {
    console.error("[early-access] save failed", error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  return { ok: true };
}

/** Admin: every request, newest first. RLS lets only super admins read the table. */
export async function listEarlyAccessRequests(): Promise<EarlyAccessRow[]> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new ForbiddenError("Super admin access required.");
  const { data, error } = await supabase.from("early_access_requests").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
