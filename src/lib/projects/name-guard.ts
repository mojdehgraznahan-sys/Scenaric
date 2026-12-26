// Server-side half of the unique-project-name rule (see ./name.ts). Used by every server action
// that creates or renames a project. The DB's unique index is the real guarantee; this turns a
// clash into a ValidationError with a readable message instead of a raw Postgres error.
import type { createClient } from "@/lib/supabase/server";
import { ValidationError } from "@/lib/ai/errors";
import { DUPLICATE_PROJECT_NAME_MESSAGE, isProjectNameTaken } from "./name";

type Supabase = ReturnType<typeof createClient>;

/** The names of every project in the org (archived included). */
export async function orgProjectNames(supabase: Supabase, orgId: string): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase.from("projects").select("id, name").eq("org_id", orgId);
  if (error) throw error;
  return data;
}

/** Throws a ValidationError when another project in the org already uses this name. */
export async function assertProjectNameAvailable(supabase: Supabase, orgId: string, name: string, excludeId?: string): Promise<void> {
  if (isProjectNameTaken(await orgProjectNames(supabase, orgId), name, excludeId)) {
    throw new ValidationError(DUPLICATE_PROJECT_NAME_MESSAGE);
  }
}

/** Same check for an existing project, looking up its org first. */
export async function assertProjectRenameAvailable(supabase: Supabase, projectId: string, name: string): Promise<void> {
  const { data, error } = await supabase.from("projects").select("org_id").eq("id", projectId).single();
  if (error) throw error;
  await assertProjectNameAvailable(supabase, data.org_id, name, projectId);
}

/** A unique-index violation on the name (two saves racing) becomes the same readable error. */
export function duplicateNameError(error: { code?: string; message?: string }): Error {
  if (error.code === "23505" && /projects_org_name_unique_idx/.test(error.message ?? "")) {
    return new ValidationError(DUPLICATE_PROJECT_NAME_MESSAGE);
  }
  return error as Error;
}
