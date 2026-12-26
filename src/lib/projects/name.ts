// Project names are unique within an org, ignoring case and surrounding spaces. The database
// enforces the same rule (supabase/migrations/0061_unique_project_names.sql); this file holds
// the matching client-safe checks so screens can say so before they save, and server actions
// can turn a clash into a readable message.

export const DUPLICATE_PROJECT_NAME_MESSAGE = "Your organization already has a project with this name. Choose a different one.";

/** The form two names are compared in: trimmed and lower-cased, as the DB's unique index does. */
export function projectNameKey(name: string): string {
  return (name ?? "").trim().toLowerCase();
}

/** True when another project in the list (archived ones included) already uses this name. */
export function isProjectNameTaken(projects: readonly { id: string; name: string }[], name: string, excludeId?: string | null): boolean {
  const key = projectNameKey(name);
  if (!key) return false;
  return projects.some((p) => p.id !== excludeId && projectNameKey(p.name) === key);
}

/**
 * The first free name for a copy of `base`: "X (Copy)", then "X (Copy 2)", "X (Copy 3)", …
 */
export function nextCopyName(base: string, taken: readonly string[]): string {
  const used = new Set(taken.map(projectNameKey));
  const root = base.trim();
  let candidate = `${root} (Copy)`;
  for (let n = 2; used.has(projectNameKey(candidate)); n++) candidate = `${root} (Copy ${n})`;
  return candidate;
}
