"use client";

// Glossary (/glossary): every method term with its one-line explanation, grouped in the order the
// steps meet them. The text is the same glossary.ts the in-page tooltips use, so the two never
// disagree. Styled like Settings › Project: one card, sections split by a hairline, Settings'
// type sizes and colours. Search filters names and explanations; /glossary#wind-tunnel jumps to
// and highlights one term.
import { OpenSampleLink } from "@/components/open-sample-link";
import * as React from "react";
import { cn } from "@/lib/utils";
import { useNavigate } from "@/lib/use-navigate";
import { INPUT_CLASS } from "@/components/project-setup/basics";
import { GlossaryIcon } from "@/components/glossary-icons";
import { GLOSSARY, GLOSSARY_ENTRIES, GLOSSARY_GROUPS, glossaryAnchor, type GlossaryGroup } from "@/lib/glossary";
import { PAGE_TITLE } from "@/components/ui/page-header";

const GROUP_SUB: Record<GlossaryGroup, string> = {
  Setup: "Where every project starts.",
  Signals: "What could shape your future, and what's pulling on it.",
  Matrix: "How you sort signals to find the two that shape your futures.",
  Futures: "The four worlds you plan for, and the one you aim for.",
  Monitoring: "How you can tell which future is arriving.",
  Strategy: "The moves you make, and how they hold up across the futures.",
};

export function PageGlossary() {
  const navigate = useNavigate();
  const [query, setQuery] = React.useState("");
  const [highlight, setHighlight] = React.useState<string | null>(null);

  // /glossary#wind-tunnel: scroll to that term and highlight it briefly.
  React.useEffect(() => {
    const go = () => {
      const anchor = window.location.hash.slice(1);
      if (!anchor) return;
      const el = document.getElementById(anchor);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlight(anchor);
      window.setTimeout(() => setHighlight((h) => (h === anchor ? null : h)), 2200);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  const q = query.trim().toLowerCase();
  const shown = q ? GLOSSARY_ENTRIES.filter((e) => e.name.toLowerCase().includes(q) || GLOSSARY[e.id].toLowerCase().includes(q)) : GLOSSARY_ENTRIES;

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-[860px] rounded-xl border border-border bg-card p-6 shadow-card">
        <h1 className={cn(PAGE_TITLE, "mb-3.5")}>Glossary</h1>

        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="max-w-[520px] text-ui text-muted-foreground">
              The words this app uses, each in one line, in the order the steps meet them. The same explanations appear when you hover over a dotted word.{" "}
              <OpenSampleLink>See them all in the sample project →</OpenSampleLink>
            </span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search terms…" aria-label="Search terms" className={cn(INPUT_CLASS, "w-[240px]")} />
          </div>

          {shown.length === 0 && <p className="text-body text-muted-foreground">No term matches “{query.trim()}”.</p>}

          {GLOSSARY_GROUPS.map((group) => {
            const entries = shown.filter((e) => e.group === group);
            if (entries.length === 0) return null;
            return (
              <section key={group} aria-labelledby={`glossary-${group}`} className="flex flex-col gap-2.5 border-t border-hairline pt-[18px]">
                <div>
                  <div id={`glossary-${group}`} className="text-sm font-semibold">
                    {group}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{GROUP_SUB[group]}</div>
                </div>
                <div className="flex flex-col">
                  {entries.map((e, i) => {
                    const anchor = glossaryAnchor(e.id);
                    return (
                      <div
                        key={e.id}
                        id={anchor}
                        className={cn(
                          "flex scroll-mt-20 items-start gap-3 rounded-md px-2 py-2.5 transition-colors",
                          i > 0 && "border-t border-hairline",
                          highlight === anchor && "bg-brand-orangeLight"
                        )}
                      >
                        <span aria-hidden className="mt-px inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-brand-orangeLight text-brand-orange700">
                          <GlossaryIcon id={e.id} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-body font-medium leading-[1.45] text-brand-dark">{e.name}</div>
                          <div className="mt-0.5 text-ui leading-[1.5] text-muted-foreground">{GLOSSARY[e.id]}</div>
                          <button onClick={() => navigate(e.where.route)} className="mt-1 text-xs font-medium text-brand-orange700 hover:underline">
                            Where you&apos;ll see it: {e.where.label} →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
