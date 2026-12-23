"use client";

// Super admin view-as switching (0057 admin_set_viewing_org). Both directions end in a full page
// load on /projects: the store keeps the active project, signals, matrix etc. in memory, and a
// reload is the one reliable way to drop everything that belonged to the previous workspace.
async function setViewing(orgId: string | null): Promise<void> {
  const res = await fetch("/api/admin/view-as", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${res.status}).`);
  }
  window.location.assign("/projects");
}

export function enterViewAs(orgId: string): Promise<void> {
  return setViewing(orgId);
}

export function exitViewAs(): Promise<void> {
  return setViewing(null);
}
