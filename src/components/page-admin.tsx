"use client";

// Super admin console: every workspace with its members, projects, methodology progress and
// last activity, so a stuck beta user can be found by email and their step seen at a glance.
// "Open workspace" enters view-as (full access, logged in admin_access_log) and lands on that
// workspace's projects.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, TOTAL_PROJECT_STEPS } from "@/lib/org-roles";
import { enterViewAs } from "@/lib/view-as";
import { useStore } from "@/lib/store";
import type { AdminOrgRow } from "@/lib/actions/admin";

function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function StepBar({ done }: { done: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-[2px]">
        {Array.from({ length: TOTAL_PROJECT_STEPS }, (_, i) => (
          <span key={i} className={cn("h-2 w-2 rounded-[2px]", i < done ? "bg-brand-orange" : "bg-[#E5E7EB]")} />
        ))}
      </div>
      <span className="font-mono text-[11px] text-text-3">
        {done}/{TOTAL_PROJECT_STEPS}
      </span>
    </div>
  );
}

export function PageAdmin() {
  const store = useStore();
  const [orgs, setOrgs] = React.useState<AdminOrgRow[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [opening, setOpening] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/orgs");
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error || `Request failed (${res.status}).`);
        if (!cancelled) setOrgs(body as AdminOrgRow[]);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Couldn't load workspaces.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = React.useMemo(() => {
    if (!orgs) return [];
    const q = query.trim().toLowerCase();
    if (!q) return orgs;
    return orgs.filter(
      (o) =>
        o.org_name.toLowerCase().includes(q) ||
        o.members.some((m) => m.email.toLowerCase().includes(q) || (m.name ?? "").toLowerCase().includes(q)) ||
        o.projects.some((p) => p.name.toLowerCase().includes(q))
    );
  }, [orgs, query]);

  const open = async (orgId: string) => {
    setOpening(orgId);
    setError(null);
    try {
      await enterViewAs(orgId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open that workspace.");
      setOpening(null);
    }
  };

  const viewingId = store.user.viewingOrg?.id ?? null;

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-[1100px]">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em]">All workspaces</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Find a user by email, see how far each project has got, and open the workspace to help. Opening a workspace gives you full
              access and is logged.
            </p>
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workspace, member or project…"
            className="w-[300px]"
          />
        </div>

        {error && <div className="mb-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>}

        {!orgs && !error && <p className="text-sm text-muted-foreground">Loading workspaces…</p>}

        {orgs && (
          <div className="mb-3 font-mono text-[11px] text-text-3">
            {filtered.length} OF {orgs.length} WORKSPACES · MOST RECENTLY ACTIVE FIRST
          </div>
        )}

        <div className="flex flex-col gap-3">
          {filtered.map((o) => {
            const activeProjects = o.projects.filter((p) => !p.archived);
            const isHome = o.members.some((m) => m.id === store.user.id);
            return (
              <div key={o.org_id} className="rounded-xl border border-border bg-white p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="truncate text-[15px] font-semibold">{o.org_name}</div>
                      <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{o.plan}</span>
                      {isHome && (
                        <span className="rounded bg-brand-orangeLight px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-orange700">
                          Yours
                        </span>
                      )}
                      {viewingId === o.org_id && (
                        <span className="rounded bg-brand-dark px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Viewing</span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-text-3">
                      CREATED {relativeTime(o.created_at).toUpperCase()} · LAST ACTIVE {relativeTime(o.last_activity).toUpperCase()}
                      {o.pending_invites > 0 ? ` · ${o.pending_invites} PENDING INVITE${o.pending_invites === 1 ? "" : "S"}` : ""}
                    </div>
                  </div>
                  {!isHome && (
                    <Button
                      variant={viewingId === o.org_id ? "ghost" : "dark"}
                      size="sm"
                      disabled={!!opening}
                      // Already inside this workspace: just go back to it — re-entering would log a second session.
                      onClick={() => (viewingId === o.org_id ? window.location.assign("/projects") : open(o.org_id))}
                    >
                      {opening === o.org_id ? "Opening…" : viewingId === o.org_id ? "Go to workspace" : "Open workspace"}
                    </Button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-text-3">
                      Members ({o.members.length})
                    </div>
                    {o.members.map((m) => (
                      <div key={m.id} className="flex items-baseline justify-between gap-3 py-0.5 text-[13px]">
                        <span className="truncate">
                          {m.name ? `${m.name} · ` : ""}
                          <span className="text-muted-foreground">{m.email}</span>
                        </span>
                        <span className="font-mono text-[10.5px] text-text-3">{ROLE_LABELS[m.role].toUpperCase()}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-text-3">
                      Projects ({activeProjects.length}
                      {o.projects.length > activeProjects.length ? ` + ${o.projects.length - activeProjects.length} archived` : ""})
                    </div>
                    {o.projects.length === 0 && <div className="text-[13px] text-muted-foreground">No projects yet.</div>}
                    {o.projects.map((p) => (
                      <div key={p.id} className={cn("flex items-center justify-between gap-3 py-0.5 text-[13px]", p.archived && "opacity-50")}>
                        <span className="min-w-0 truncate">
                          {p.name}
                          <span className="ml-1.5 font-mono text-[10.5px] text-text-3">{relativeTime(p.updated_at)}</span>
                        </span>
                        <StepBar done={p.steps_complete} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
