"use client";

// The top of Home, shown above both the Setup and CEO views (2026-12-27, beta feedback): the
// focal question, one next step with its "done when", and what changed since you were last here.
// Data: getHomeSummary (actions/home.ts), rules: next-step.ts.
import { OpenSampleLink } from "@/components/open-sample-link";
import { Term } from "@/components/term";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { useNavigate } from "@/lib/use-navigate";
import type { HomeSummary } from "@/lib/actions/home";
import { stepNumber, TOTAL_STEPS } from "@/lib/step-tracker";
import { isGatedPage } from "@/lib/step-access";
import { useStore } from "@/lib/store";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function HomeSummaryStrip({ summary, error }: { summary: HomeSummary | null; error: boolean }) {
  const navigate = useNavigate();
  const store = useStore();
  if (error) return <div className="mb-3.5 text-ui text-danger">Couldn&apos;t load your next step. Try reloading.</div>;
  if (!summary) return <div className="mb-3.5 h-[148px] animate-pulse rounded-xl bg-hairline" aria-label="Loading" />;
  const { next, since } = summary;
  // If the next step isn't open yet (step-access.ts), point at what has to happen first instead.
  const nextPage = next.route.replace(/^\//, "").split(/[?#]/)[0];
  const blocked = store.stepAccess && isGatedPage(nextPage) && !store.stepAccess.open[nextPage] ? store.stepAccess.need[nextPage] : null;
  const label = "font-mono text-2xs font-medium uppercase tracking-[0.06em]";

  return (
    <div className="mb-3.5 flex flex-col gap-3">
      {/* Focal question bar */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-border bg-white px-4 py-2.5">
        <span className={`${label} text-text-3`}>
          <Term id="focal_question">Focal question</Term>
        </span>
        {summary.focalQuestion ? (
          <span className="min-w-0 flex-1 text-sm font-medium leading-[1.45] text-brand-dark">
            {summary.focalQuestion}
            {summary.horizon && <span className="font-normal text-muted-foreground"> · {summary.horizon}</span>}
          </span>
        ) : (
          <span className="min-w-0 flex-1 text-[14px] text-muted-foreground">No focal question yet.</span>
        )}
        <button onClick={() => navigate("/setup#focal-question")} className="text-ui font-semibold text-brand-orange700 hover:underline">
          {summary.focalQuestion ? "Edit" : "Add one"}
        </button>
      </div>

      <div className={summary.isSample ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"}>
        {/* One main action */}
        <div className="flex flex-col items-start gap-1.5 rounded-xl border border-brand-orange100 bg-brand-orangeLight p-4">
          <span className={`${label} text-brand-orange700`}>
            {next.kind === "step" ? (next.step ? `Your next step · Step ${stepNumber(next.step)} of ${TOTAL_STEPS}` : "Your next step") : "Next"}
          </span>
          <span className="text-[16px] font-semibold leading-[1.35] text-brand-dark">{next.title}</span>
          {next.doneWhen && <span className="text-body leading-[1.5] text-text-1">{next.doneWhen}</span>}
          {next.soFar && <span className="text-ui text-muted-foreground">{next.soFar}</span>}
          {blocked && (
            <span className="text-ui leading-[1.5] text-text-1">
              <b className="font-semibold">First:</b> {blocked.text}
            </span>
          )}
          <span className="mt-1.5 flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" onClick={() => navigate(blocked ? blocked.route : next.route)}>
              {blocked ? blocked.button : next.button} <Icons.ArrowRight size={12} />
            </Button>
            <OpenSampleLink>See a finished example →</OpenSampleLink>
          </span>
        </div>

        {/* Since you were last here (not on the read-only sample) */}
        {summary.isSample ? null : (
        <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-white p-4">
          <span className={`${label} text-text-3`}>
            Since you were last here{since.since ? ` · ${shortDate(since.since)}` : ""}
          </span>
          {!since.since ? (
            <span className="text-body leading-[1.5] text-muted-foreground">We&apos;ll show what changed here the next time you come back.</span>
          ) : since.items.length === 0 ? (
            <span className="text-body leading-[1.5] text-muted-foreground">Nothing has changed since then.</span>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {since.items.map((it) => (
                <li key={it.key}>
                  <button onClick={() => navigate(it.route)} className="text-left text-body leading-[1.45] text-brand-dark hover:text-brand-orange700 hover:underline">
                    {it.label} →
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
