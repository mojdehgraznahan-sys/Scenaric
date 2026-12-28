"use server";

// The sample project (Kettlebrook Coffee): read-only for every signed-in user, copied into a
// workspace on request. Content: src/lib/sample/kettlebrook.ts; writer: src/lib/sample/seed.ts;
// read access: 0077_sample_project.sql.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ForbiddenError, ValidationError } from "@/lib/ai/errors";
import { seedSampleProject } from "@/lib/sample/seed";
import { SAMPLE } from "@/lib/sample/kettlebrook";

export interface SampleProject {
  id: string;
  name: string;
  company: string | null;
  industry: string | null;
  horizon: string;
  focal_question: string;
}

/** The shared sample project, or null when it hasn't been created yet. */
export async function getSampleProject(): Promise<SampleProject | null> {
  const supabase = createClient();
  const { data: id, error } = await supabase.rpc("sample_project_id");
  if (error || !id) return null;
  const { data } = await supabase.from("projects").select("id, name, company, industry, horizon, focal_question").eq("id", id).maybeSingle();
  return data ?? null;
}

/**
 * Admin: create the sample, or replace it with a fresh copy (which also brings its dates up to
 * date). Returns the reason on failure rather than throwing, since production hides thrown
 * messages from server actions and only super admins call this.
 */
export async function refreshSampleProject(): Promise<{ ok: true; projectId: string } | { ok: false; error: string }> {
  try {
    return { ok: true, projectId: await refreshSample() };
  } catch (err) {
    console.error("[sample] refresh failed", err);
    const e = err as { message?: string; details?: string; hint?: string };
    return { ok: false, error: [e.message, e.details, e.hint].filter(Boolean).join(" · ") || "Unknown error" };
  }
}

async function refreshSample(): Promise<string> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new ForbiddenError("Super admin access required.");
  const { data: me } = await supabase.from("profiles").select("is_super_admin").eq("id", auth.user.id).single();
  if (!me?.is_super_admin) throw new ForbiddenError("Super admin access required.");

  const admin = createAdminClient();
  let { data: org } = await admin.from("orgs").select("id").eq("is_sample", true).maybeSingle();
  if (!org) {
    const { data: created, error } = await admin.from("orgs").insert({ name: "Scenaric sample", is_sample: true }).select("id").single();
    if (error) throw error;
    org = created;
  }
  // Everything hangs off the project and cascades with it.
  const { error: deleteError } = await admin.from("projects").delete().eq("org_id", org.id);
  if (deleteError) throw deleteError;
  const projectId = await seedSampleProject(admin, { orgId: org.id, name: SAMPLE.project.name, createdBy: null });
  revalidatePath("/projects");
  return projectId;
}

/**
 * "Make my own copy": the sample, editable, in the signed-in user's workspace. Returns the new
 * project's id, or the reason it couldn't (returned, not thrown, so the user sees it in production).
 */
export async function copySampleProject(): Promise<{ ok: true; projectId: string } | { ok: false; error: string }> {
  try {
    return { ok: true, projectId: await copySample() };
  } catch (err) {
    console.error("[sample] copy failed", err);
    if (err instanceof ValidationError || err instanceof ForbiddenError) return { ok: false, error: err.message };
    return { ok: false, error: "Couldn't make the copy. Try again in a moment." };
  }
}

async function copySample(): Promise<string> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new ForbiddenError("Please sign in again.");
  const { data: me, error: meError } = await supabase.from("profiles").select("org_id, role, is_super_admin, viewing_org_id").eq("id", auth.user.id).single();
  if (meError) throw meError;
  // A super admin inside view-as acts in the viewed workspace (current_org_id, 0057).
  const orgId = me.is_super_admin && me.viewing_org_id ? me.viewing_org_id : me.org_id;
  const role = me.is_super_admin && me.viewing_org_id ? "owner" : me.role;
  if (role === "viewer") throw new ValidationError("View-only members can't create projects. Ask an owner or editor to make the copy.");

  const admin = createAdminClient();
  const { data: existing } = await admin.from("projects").select("name").eq("org_id", orgId);
  const taken = new Set((existing ?? []).map((p) => p.name.trim().toLowerCase()));
  const base = `${SAMPLE.project.name} (sample)`;
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${SAMPLE.project.name} (sample ${n})`;

  const projectId = await seedSampleProject(admin, { orgId, name, createdBy: auth.user.id });
  revalidatePath("/projects");
  return projectId;
}
