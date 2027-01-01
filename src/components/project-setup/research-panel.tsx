"use client";

// Industry research panel (prototype V3Research), beside every onboarding step and inline in
// Settings › Project. Runs researchIndustry on the user's click, or once by itself in onboarding
// as soon as the project exists (`autoStart`), so it's done by the time the AI suggests signals
// and events from it (design/2027-01-01-signals-events-flow, Phase 2). It's the one web-search
// step in onboarding/Settings (SCHWARTZ_METHODOLOGY_SKILL.md); findings carry their source and
// also land in the Knowledge Base as unconfirmed suggestions.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { IndustryResearch } from "@/lib/actions/ai-industry-research";

// Through the API route, not the server action: a page's server actions run one at a time, and
// this takes a minute or more (see src/app/api/projects/[id]/research/route.ts).
async function requestResearch(projectId: string): Promise<IndustryResearch> {
  const res = await fetch(`/api/projects/${projectId}/research`, { method: "POST" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body && typeof body.error === "string" ? body.error : "");
  return body as IndustryResearch;
}

function messageFor(err: unknown): string {
  // Server actions surface the thrown message; ValidationError ones (rate limit, no industry) are
  // written for the user.
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/^\[|internal|fetch/i.test(m) ? m : "Research didn't finish. Try again in a moment.";
}

export function ResearchPanel({
  projectId,
  industry,
  research,
  onResearch,
  ensureProject,
  inline,
  readOnly,
  autoStart,
  onBusyChange,
}: {
  projectId: string | null;
  industry: string | null;
  research: IndustryResearch | null;
  onResearch: (r: IndustryResearch) => void;
  /** Onboarding step 1: create the project first (needs a name) when research is asked for before it exists. */
  ensureProject?: () => Promise<string | null>;
  inline?: boolean;
  readOnly?: boolean;
  /** Run once by itself when the project exists, has an industry and has no research yet. */
  autoStart?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [auto, setAuto] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const run = async (byItself = false) => {
    setAuto(byItself);
    setBusy(true);
    setError(null);
    try {
      const id = projectId ?? (ensureProject ? await ensureProject() : null);
      if (!id) {
        setError("Give the project a name first.");
        return;
      }
      onResearch(await requestResearch(id));
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  // Once per mount: a failed or rate-limited automatic run isn't retried by itself.
  const autoStarted = React.useRef(false);
  React.useEffect(() => {
    if (!autoStart || autoStarted.current || readOnly || busy || research || !projectId || !industry) return;
    autoStarted.current = true;
    void run(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, readOnly, research, projectId, industry]);

  const byCategory = React.useMemo(() => {
    const groups = new Map<string, IndustryResearch["findings"]>();
    for (const f of research?.findings ?? []) groups.set(f.category, [...(groups.get(f.category) ?? []), f]);
    return Array.from(groups.entries());
  }, [research]);

  return (
    <aside
      aria-label="Industry research"
      className={cn("flex flex-col gap-2.5 rounded-[14px] border border-border bg-subtle p-3.5", !inline && "lg:sticky lg:top-5")}
    >
      <div className="flex items-center gap-1.5">
        <Icons.Sparkle size={12} stroke="#C2410C" />
        <span className="font-mono text-meta tracking-[0.06em] text-text-2">INDUSTRY RESEARCH</span>
      </div>
      {!industry ? (
        <span className="text-ui leading-[1.5] text-muted-foreground">
          Choose your industry and the AI can research competitors, regulation, markets and news for you.
        </span>
      ) : (
        <>
          <span className="text-ui leading-[1.5] text-text-2">
            {research
              ? "The AI uses these when it suggests your signals and events. They also go into your Knowledge Base."
              : `Get a quick read on what's changing in ${industry.toLowerCase()}: competitor moves, new regulation, market shifts and recent news.`}
          </span>
          {!readOnly && (
            <Button variant="ghost" size="sm" className="self-start" disabled={busy || research?.runsLeftThisHour === 0} onClick={() => void run()}>
              {busy ? "Researching…" : research ? "Research again" : `Research ${industry} with AI`}
            </Button>
          )}
          {busy && (
            <span role="status" className="text-xs leading-[1.45] text-brand-orange700">
              {auto ? `Researching ${industry.toLowerCase()} while you answer. This takes a minute or two.` : "Scanning sources… this can take a minute."}
            </span>
          )}
          {error && (
            <span role="alert" className="text-xs leading-[1.45] text-danger">
              {error}
            </span>
          )}
          {research && !busy && (
            <>
              <span className="text-meta text-muted-foreground">
                {research.findings.length} finding{research.findings.length === 1 ? "" : "s"} · {research.industry}
                {research.runsLeftThisHour === 0 ? " · you can research again later this hour" : ""}
              </span>
              {byCategory.map(([cat, items]) => (
                <div key={cat} className="flex flex-col gap-1.5 border-t border-border pt-2">
                  <div className="text-meta font-semibold">{cat}</div>
                  {items.map((f) => (
                    <div key={f.id} className="text-xs leading-[1.45] text-text-2">
                      {f.text}{" "}
                      <a href={f.sourceUrl} target="_blank" rel="noreferrer noopener" className="whitespace-nowrap text-brand-orange700 underline">
                        {f.sourceTitle ? (f.sourceTitle.length > 40 ? f.sourceTitle.slice(0, 38) + "…" : f.sourceTitle) : "Source"}
                      </a>
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}
        </>
      )}
    </aside>
  );
}
