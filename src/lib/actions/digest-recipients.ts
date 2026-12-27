"use server";

// Who gets the digest email for a project (0074). Opt-in per person: each member adds or removes
// only themselves (RLS enforces that); the list itself is visible to the whole workspace.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface DigestRecipient {
  id: string;
  name: string;
  email: string;
  isCurrentUser: boolean;
}

export async function listDigestRecipients(projectId: string): Promise<DigestRecipient[]> {
  const supabase = createClient();
  const [{ data: rows, error }, { data: auth }] = await Promise.all([
    supabase.from("digest_recipients").select("profile_id").eq("project_id", projectId),
    supabase.auth.getUser(),
  ]);
  if (error) throw error;
  if (rows.length === 0) return [];
  const { data: people, error: peopleError } = await supabase
    .from("profiles")
    .select("id, name, email")
    .in(
      "id",
      rows.map((r) => r.profile_id)
    );
  if (peopleError) throw peopleError;
  return people.map((p) => ({ id: p.id, name: p.name ?? "", email: p.email, isCurrentUser: p.id === auth.user?.id }));
}

export async function setMyDigestSubscription(projectId: string, on: boolean): Promise<void> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Not signed in.");
  const { error } = on
    ? await supabase.from("digest_recipients").upsert({ project_id: projectId, profile_id: auth.user.id }, { onConflict: "project_id,profile_id", ignoreDuplicates: true })
    : await supabase.from("digest_recipients").delete().eq("project_id", projectId).eq("profile_id", auth.user.id);
  if (error) throw error;
  revalidatePath("/settings");
}
