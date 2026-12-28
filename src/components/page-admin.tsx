"use client";

// Super admin console: every workspace with its members, projects, methodology progress and
// last activity, so a stuck beta user can be found by email and their step seen at a glance.
// "Open workspace" enters view-as (full access, logged in admin_access_log) and lands on that
// workspace's projects.
import { refreshSampleProject } from "@/lib/actions/sample";
import { listEarlyAccessRequests, type EarlyAccessRow } from "@/lib/actions/early-access";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, TOTAL_PROJECT_STEPS } from "@/lib/org-roles";
import { enterViewAs } from "@/lib/view-as";
import { useStore } from "@/lib/store";
import type { AdminOrgRow } from "@/lib/actions/admin";
import type { ChoicesBackfillRow } from "@/lib/actions/choices-backfill";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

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

// Matrix v3 choices backfill (choices-backfill.ts): dry run first, read the report, then apply.
// Apply only appears after a dry run and asks for confirmation — it drafts choices with one model
// call per project that has none, and writes pre-filled bets.
function BackfillCard() {
  const [rows, setRows] = React.useState<ChoicesBackfillRow[] | null>(null);
  const [mode, setMode] = React.useState<"dry" | "applied" | null>(null);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const run = async (apply: boolean) => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/backfill-choices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || `Request failed (${res.status}).`);
      setRows(body as ChoicesBackfillRow[]);
      setMode(apply ? "applied" : "dry");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The backfill failed.");
    } finally {
      setRunning(false);
      setConfirmOpen(false);
    }
  };

  const pending = rows?.filter((r) => r.choicesCreated > 0 || r.betsPrefilled > 0) ?? [];
  const totals = (rows ?? []).reduce(
    (t, r) => ({ choices: t.choices + r.choicesCreated, bets: t.bets + r.betsPrefilled, reanswer: t.reanswer + r.flaggedForReanswer }),
    { choices: 0, bets: 0, reanswer: 0 }
  );
  const draftProjects = rows?.filter((r) => r.choicesCreated > 0).length ?? 0;

  return (
    <div className="mb-6 rounded-xl border border-border bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[14px] font-semibold">Maintenance · Matrix v3 choices backfill</div>
          <p className="mt-1 max-w-[680px] text-[12.5px] text-muted-foreground">
            Drafts strategic choices for every project that has Matrix placements but no choices, and pre-fills each old placement&apos;s bet
            from its earlier answer. It never ticks choices for a placement: those keep the &quot;placed with the old question&quot; note
            until the user re-answers. Start with a dry run; it writes nothing and makes no AI calls.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" disabled={running} onClick={() => run(false)}>
            {running && !confirmOpen ? "Running…" : "Dry run"}
          </Button>
          {mode === "dry" && pending.length > 0 && (
            <Button variant="dark" size="sm" disabled={running} onClick={() => setConfirmOpen(true)}>
              Apply…
            </Button>
          )}
        </div>
      </div>

      {error && <div className="mt-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#7F1D1D]">{error}</div>}

      {rows && (
        <div className="mt-3">
          <div className="mb-1.5 font-mono text-[11px] text-text-3">
            {mode === "applied" ? "APPLIED" : "DRY RUN"} · {rows.length} PROJECT{rows.length === 1 ? "" : "S"} WITH PLACEMENTS · {totals.choices} CHOICES{" "}
            {mode === "applied" ? "CREATED" : "TO DRAFT"} · {totals.bets} BETS {mode === "applied" ? "PRE-FILLED" : "TO PRE-FILL"} · {totals.reanswer} TO
            RE-ANSWER
          </div>
          {rows.length === 0 ? (
            <div className="text-[13px] text-muted-foreground">No project has Matrix placements, so there&apos;s nothing to backfill.</div>
          ) : (
            <table className="w-full text-left text-[12.5px]">
              <thead className="font-mono text-[10.5px] uppercase text-text-3">
                <tr>
                  <th className="py-1 font-normal">Project</th>
                  <th className="py-1 text-right font-normal">Placements</th>
                  <th className="py-1 text-right font-normal">Choices</th>
                  <th className="py-1 text-right font-normal">Bets</th>
                  <th className="py-1 text-right font-normal">To re-answer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.projectId} className="border-t border-[#F3F4F6]">
                    <td className="py-1.5">
                      {r.projectName}
                      {r.error && <div className="text-[11.5px] text-[#B91C1C]">{r.error}</div>}
                    </td>
                    <td className="py-1.5 text-right font-mono">{r.placements}</td>
                    <td className="py-1.5 text-right font-mono">{r.choicesCreated || "—"}</td>
                    <td className="py-1.5 text-right font-mono">{r.betsPrefilled || "—"}</td>
                    <td className="py-1.5 text-right font-mono">{r.flaggedForReanswer || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={(o) => !running && setConfirmOpen(o)}>
        <DialogContent className="max-w-[440px] rounded-2xl p-6">
          <DialogTitle className="mb-2 text-lg font-semibold tracking-[-0.01em]">Apply the backfill?</DialogTitle>
          <p className="text-[13px] text-muted-foreground">
            This drafts choices for {draftProjects} project{draftProjects === 1 ? "" : "s"} (one AI call each) and pre-fills {totals.bets} bet
            {totals.bets === 1 ? "" : "s"}. It changes customer data on whichever database this app points at. It&apos;s safe to run again: projects
            that already have choices are skipped.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={running} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" disabled={running} onClick={() => run(true)}>
              {running ? "Applying…" : "Apply"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// The shared read-only sample project (Kettlebrook Coffee, 0077). Creating it again replaces the
// old one with a fresh copy, which also brings its dates up to date (do this before a demo).
function SampleProjectCard() {
  const store = useStore();
  const [state, setState] = React.useState<"idle" | "working" | "done" | "error">("idle");
  // Super admins only see this page, so the real reason is shown rather than "check the logs".
  const [detail, setDetail] = React.useState<string | null>(null);
  const refresh = async () => {
    setState("working");
    setDetail(null);
    try {
      const res = await refreshSampleProject();
      if (!res.ok) {
        setDetail(res.error);
        setState("error");
        return;
      }
      setState("done");
      // Pick up the new sample's id (the old one was replaced).
      window.setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      console.error("[admin] sample refresh failed", err);
      setDetail(err instanceof Error ? err.message : String(err));
      setState("error");
    }
  };
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white p-4">
      <div>
        <div className="text-[15px] font-semibold">Sample project</div>
        <div className="mt-0.5 text-[12.5px] text-muted-foreground">
          {store.sampleProject ? `${store.sampleProject.name} is live for every signed-in user, read-only.` : "Not created yet."} Refreshing replaces it
          with a fresh copy and brings its dates up to date.
        </div>
        {state === "error" && (
          <div className="mt-1 text-[12.5px] text-[#B91C1C]">
            Couldn&apos;t create the sample{detail ? `: ${detail}` : "."}
          </div>
        )}
        {state === "done" && <div className="mt-1 text-[12.5px] text-[#047857]">Done. Reloading…</div>}
      </div>
      <Button variant="dark" size="sm" disabled={state === "working"} onClick={() => void refresh()}>
        {state === "working" ? "Working…" : store.sampleProject ? "Refresh the sample" : "Create the sample"}
      </Button>
    </div>
  );
}

// Requests from the landing page's "Request early access" form (0073), newest first.
function EarlyAccessCard() {
  const [rows, setRows] = React.useState<EarlyAccessRow[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    listEarlyAccessRequests()
      .then(setRows)
      .catch((err) => {
        console.error("[admin] failed to load early access requests", err);
        setError("Couldn't load early access requests.");
      });
  }, []);
  return (
    <div className="mb-5 rounded-xl border border-border bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold">Early access requests{rows ? ` · ${rows.length}` : ""}</div>
          <div className="mt-0.5 text-[12.5px] text-muted-foreground">From the landing page. Invite people from your own workspace&apos;s Settings › Members.</div>
        </div>
        {rows && rows.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide" : "Show"}
          </Button>
        )}
      </div>
      {error && <div className="mt-2 text-[13px] text-[#B91C1C]">{error}</div>}
      {!rows && !error && <div className="mt-2 text-[13px] text-muted-foreground">Loading…</div>}
      {rows && rows.length === 0 && <div className="mt-2 text-[13px] text-muted-foreground">No requests yet.</div>}
      {open && rows && rows.length > 0 && (
        <div className="mt-3 flex flex-col">
          {rows.map((r, i) => (
            <div key={r.id} className={cn("flex flex-col gap-0.5 py-2 text-[13px]", i > 0 && "border-t border-[#F3F4F6]")}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  <span className="font-medium">{r.name}</span> · <span className="text-muted-foreground">{r.email}</span>
                </span>
                <span className="font-mono text-[10.5px] text-text-3">{relativeTime(r.updated_at).toUpperCase()}</span>
              </div>
              {(r.company || r.role) && <div className="text-[12.5px] text-[#374151]">{[r.role, r.company].filter(Boolean).join(" · ")}</div>}
              {r.message && <div className="text-[12.5px] leading-[1.5] text-muted-foreground">{r.message}</div>}
            </div>
          ))}
        </div>
      )}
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

        <BackfillCard />

        <EarlyAccessCard />

        <SampleProjectCard />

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
