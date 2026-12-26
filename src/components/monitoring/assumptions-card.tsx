"use client";

// "Assumptions we're counting on" (Matrix v4 plan, Step 5b, 2026-12-26). The forces the team put
// in the Matrix's "Plan around it" quadrant, each with the end they expect: those ends are built
// into all four futures, so if one flips, every future needs a second look.
//
// Plain data, no AI call, nothing stored: confirmed top-left placements (store.matrixPlacements)
// and the events linked to each force's two ends (store.events).
//   Under pressure  — an event linked to the OPPOSITE end has happened (status "observed").
//   Worth watching  — only possible (not yet happened) events point to the opposite end.
//   Holding         — nothing points the other way.
//   No direction    — "Which way?" not answered yet; links to the force on the Matrix.
import * as React from "react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { mxQuadrantOf } from "@/lib/matrix-v4-mapping";
import type { EventItem, Signal } from "@/lib/types";

type Status = "pressure" | "watch" | "holding" | "unset";

const STATUS: Record<Status, { label: string; cls: string; rank: number }> = {
  pressure: { label: "Under pressure", cls: "bg-[#FEF2F2] text-[#B91C1C]", rank: 0 },
  unset: { label: "Which way?", cls: "bg-[#F5F3FF] text-[#6D28D9]", rank: 1 },
  watch: { label: "Worth watching", cls: "bg-[#FFFBEB] text-[#B45309]", rank: 2 },
  holding: { label: "Holding", cls: "bg-[#ECFDF5] text-[#047857]", rank: 3 },
};

interface Row {
  sig: Signal;
  expected: string | null;
  status: Status;
  against: EventItem[];
}

export function AssumptionsCard() {
  const store = useStore();
  const navigate = useNavigate();

  const rows: Row[] = React.useMemo(() => {
    const sigById = new Map(store.signals.map((s) => [s.id, s]));
    const out: Row[] = [];
    for (const p of store.matrixPlacements) {
      if (!p.confirmed || mxQuadrantOf(p) !== "predetermined") continue;
      const sig = sigById.get(p.signalId);
      if (!sig) continue;
      if (p.plausible !== "a" && p.plausible !== "b") {
        out.push({ sig, expected: null, status: "unset", against: [] });
        continue;
      }
      const opposite = p.plausible === "a" ? "b" : "a";
      const against = store.events.filter((e) => !e.wildcard && e.links.some((l) => l.signalId === sig.id && l.side === opposite));
      const happened = against.filter((e) => e.status === "observed");
      out.push({
        sig,
        expected: p.plausible === "a" ? sig.poleA : sig.poleB,
        status: happened.length > 0 ? "pressure" : against.length > 0 ? "watch" : "holding",
        against: happened.length > 0 ? happened : against,
      });
    }
    return out.sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank);
  }, [store.matrixPlacements, store.signals, store.events]);

  const pressured = rows.filter((r) => r.status === "pressure").length;

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="m-0 text-[15px] font-semibold">Assumptions we&apos;re counting on</h3>
        {pressured > 0 && <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11.5px] font-medium text-[#B91C1C]">{pressured} under pressure</span>}
      </div>
      <p className="mb-3 mt-0.5 text-[12.5px] leading-[1.5] text-muted-foreground">
        Forces you expect to settle one way, so they hold in all four futures. If one starts going the other way, every future needs a second look.
      </p>

      {rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-border p-4 text-[12.5px] text-muted-foreground">
          Nothing to watch yet. Forces you place in &ldquo;Plan around it&rdquo; (top-left of the{" "}
          <button className="border-none bg-transparent p-0 font-medium text-brand-orange700 hover:underline" onClick={() => navigate("/matrix")}>
            Matrix
          </button>
          ) appear here.
        </div>
      ) : (
        <div className="flex flex-col">
          {rows.map((r) => (
            <div key={r.sig.id} className="flex flex-col gap-1 border-t border-[#F3F4F6] py-2.5 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold leading-[1.35] text-brand-dark">{r.sig.title}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS[r.status].cls)}>{STATUS[r.status].label}</span>
              </div>
              {r.expected ? (
                <span className="text-[12px] text-[#4B5563]">
                  Expected in every future: <b className="font-medium text-brand-dark">{r.expected}</b>
                </span>
              ) : (
                <span className="text-[12px] text-[#6D28D9]">
                  You haven&apos;t said which way you expect it to go.{" "}
                  <button className="border-none bg-transparent p-0 font-medium text-[#6D28D9] underline" onClick={() => navigate(`/matrix?focus=${r.sig.id}`)}>
                    Set it on the Matrix →
                  </button>
                </span>
              )}
              {r.against.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px] text-[#4B5563]">
                  {r.against.slice(0, 3).map((e) => (
                    <li key={e.id}>
                      <span className={cn("font-mono text-[10px] uppercase", e.status === "observed" ? "text-[#B91C1C]" : "text-[#B45309]")}>
                        {e.status === "observed" ? "Happened" : "Could happen"}
                        {e.date ? ` · ${e.date}` : ""}
                      </span>{" "}
                      {e.title}
                    </li>
                  ))}
                  {r.against.length > 3 && <li className="text-text-3">+{r.against.length - 3} more pointing the other way</li>}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
