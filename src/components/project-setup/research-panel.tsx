"use client";

// Industry research panel (prototype V3Research), beside every onboarding step and inline in
// Settings › Project. Runs researchIndustry only on the user's click — the one web-search step
// in onboarding/Settings (SCHWARTZ_METHODOLOGY_SKILL.md); findings carry their source and also
// land in the Knowledge Base as unconfirmed suggestions.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { researchIndustry, type IndustryResearch } from "@/lib/actions/ai-industry-research";

function messageFor(err: unknown): string {
  // Server actions surface the thrown message; ValidationError ones (rate limit, no industry) are
  // written for the user.
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/^\[|internal|fetch/i.test(m) ? m : "Research didn't finish — try again in a moment.";
}

export function ResearchPanel({
  projectId,
  industry,
  research,
  onResearch,
  ensureProject,
  inline,
  readOnly,
}: {
  projectId: string | null;
  industry: string | null;
  research: IndustryResearch | null;
  onResearch: (r: IndustryResearch) => void;
  /** Onboarding step 1: create the project first (needs a name) when research is asked for before it exists. */
  ensureProject?: () => Promise<string | null>;
  inline?: boolean;
  readOnly?: boolean;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = projectId ?? (ensureProject ? await ensureProject() : null);
      if (!id) {
        setError("Give the project a name first.");
        return;
      }
      onResearch(await researchIndustry(id));
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  const byCategory = React.useMemo(() => {
    const groups = new Map<string, IndustryResearch["findings"]>();
    for (const f of research?.findings ?? []) groups.set(f.category, [...(groups.get(f.category) ?? []), f]);
    return Array.from(groups.entries());
  }, [research]);

  return (
    <aside
      aria-label="Industry research"
      className={cn("flex flex-col gap-2.5 rounded-[14px] border border-border bg-[#FAFAF9] p-3.5", !inline && "lg:sticky lg:top-5")}
    >
      <div className="flex items-center gap-1.5">
        <Icons.Sparkle size={12} stroke="#C2410C" />
        <span className="font-mono text-[11px] tracking-[0.06em] text-[#4B5563]">INDUSTRY RESEARCH</span>
      </div>
      {!industry ? (
        <span className="text-[12.5px] leading-[1.5] text-muted-foreground">
          Choose your industry and the AI can research competitors, regulation, markets and news for you.
        </span>
      ) : (
        <>
          <span className="text-[12.5px] leading-[1.5] text-[#4B5563]">
            {research
              ? "Findings go into your Knowledge Base and feed the narrative."
              : `Get a quick read on what's changing in ${industry.toLowerCase()}: competitor moves, new regulation, market shifts and recent news.`}
          </span>
          {!readOnly && (
            <Button variant="ghost" size="sm" className="self-start" disabled={busy || research?.runsLeftThisHour === 0} onClick={run}>
              {busy ? "Researching…" : research ? "Research again" : `Research ${industry} with AI`}
            </Button>
          )}
          {busy && (
            <span role="status" className="text-xs leading-[1.45] text-brand-orange700">
              Scanning sources… this can take a minute.
            </span>
          )}
          {error && (
            <span role="alert" className="text-xs leading-[1.45] text-[#B91C1C]">
              {error}
            </span>
          )}
          {research && !busy && (
            <>
              <span className="text-[11.5px] text-muted-foreground">
                {research.findings.length} finding{research.findings.length === 1 ? "" : "s"} · {research.industry}
                {research.runsLeftThisHour === 0 ? " · you can research again later this hour" : ""}
              </span>
              {byCategory.map(([cat, items]) => (
                <div key={cat} className="flex flex-col gap-1.5 border-t border-[#EEE] pt-2">
                  <div className="text-[11px] font-semibold">{cat}</div>
                  {items.map((f) => (
                    <div key={f.id} className="text-xs leading-[1.45] text-[#4B5563]">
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
