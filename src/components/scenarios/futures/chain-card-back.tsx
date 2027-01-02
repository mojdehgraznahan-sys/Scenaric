"use client";

// The back of a Futures postcard: that scenario's event chain as a compact vertical timeline,
// Today → events by year → End state. Each solid arrow is the sequence (an event leads to the
// next one); "also leads to" chips are the extra links (Storyline's dashed arrows). Here you can
// add, edit and remove events, move one earlier or later (which redraws the solid arrows), and
// link or unlink events. Dragging between years and likelihood × impact rating stay on the full
// Storyline page. Same data, same save path and same edit rules (chain-ops.ts) as Storyline.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useEventChain } from "@/lib/use-futures";
import { StoryForm, blankChainEvent, type StoryFormInit } from "@/components/scenarios/chain-form";
import { applyEdit, canLink, insertNewEvent, removeEvent, sortSequence, swapWithNeighbour, toggleLink, yearIsFull } from "@/lib/scenarios/chain-ops";
import { MAX_PER_YEAR } from "@/lib/scenarios/backcast";
import type { ChainEventResult } from "@/lib/actions/ai-futures";
import { ChainStepBadge } from "@/components/scenarios/chain-basis";

export function ChainCardBack({
  scenario,
  startYear,
  targetYear,
  readOnly,
  onFlipBack,
  onOpenStoryline,
}: {
  scenario: { id: string; name: string; color: string | null; tagline: string | null };
  startYear: number;
  targetYear: number;
  readOnly: boolean;
  onFlipBack: () => void;
  onOpenStoryline: () => void;
}) {
  const color = scenario.color ?? "#9CA3AF";
  const { events, loading, generating, regenerate, save, timelineStart } = useEventChain(scenario.id, startYear, targetYear, { autoGenerate: false });
  const evs = React.useMemo(() => sortSequence(events ?? []), [events]);
  const idx = React.useMemo(() => new Map(evs.map((e, i) => [e.id, i])), [evs]);
  const years = React.useMemo(() => {
    const ys: number[] = [];
    // From the chain's own start (chainStartYear), the same columns as the Storyline.
    for (let y = timelineStart + 1; y <= targetYear; y++) ys.push(y);
    return ys;
  }, [timelineStart, targetYear]);

  const [sel, setSel] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<{ mode: "add" | "edit"; init: StoryFormInit } | null>(null);
  const [linking, setLinking] = React.useState<string | null>(null);
  const [confirmDel, setConfirmDel] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3200);
    return () => clearTimeout(t);
  }, [note]);
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (linking) setLinking(null);
      else if (form) setForm(null);
      else onFlipBack();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [linking, form, onFlipBack]);

  const commit = (list: ChainEventResult[]) => {
    save(sortSequence(list)).catch((err) => {
      console.error("[futures] failed to save chain", err);
      setNote("Couldn't save that change. Try again.");
    });
  };
  const full = (y: number) => setNote(`${y} already has ${MAX_PER_YEAR} events. Move one out first.`);
  const openYears = (own?: number) => years.filter((y) => !yearIsFull(evs, y) || y === own);

  const startAdd = () => {
    const y = years.find((yr) => !yearIsFull(evs, yr));
    if (y == null) return setNote(`Every year already has ${MAX_PER_YEAR} events.`);
    setSel(null);
    setLinking(null);
    setForm({ mode: "add", init: blankChainEvent(y) });
  };

  const onFormSave = (f: StoryFormInit) => {
    const fe: ChainEventResult = { basis: null, fromEventId: null, ...f };
    if (form?.mode === "edit") {
      const old = evs.find((e) => e.id === f.id);
      if (old && old.year !== f.year && yearIsFull(evs, f.year, f.id)) return full(f.year);
      commit(applyEdit(evs, fe));
    } else {
      if (yearIsFull(evs, f.year)) return full(f.year);
      commit(insertNewEvent(evs, fe, null, true));
    }
    setForm(null);
  };

  const remove = (id: string) => {
    commit(removeEvent(evs, id));
    setConfirmDel(null);
    setSel(null);
  };

  const linkingIdx = linking ? idx.get(linking) ?? -1 : -1;
  const linkCount = evs.reduce((n, e) => n + e.links.filter((l) => idx.has(l)).length, 0);

  // ── Body ──
  let body: React.ReactNode;
  if (loading || events === null) {
    body = <div className="p-4 text-body text-muted-foreground">Loading…</div>;
  } else if (generating) {
    body = <div className="p-4 text-body text-muted-foreground">Building this chain…</div>;
  } else if (form) {
    body = (
      <div className="flex flex-col gap-2.5 p-4">
        <span className="text-sm font-semibold">{form.mode === "edit" ? `Edit event ${(idx.get(form.init.id) ?? 0) + 1}` : "New event"}</span>
        <StoryForm
          key={form.init.id}
          init={form.init}
          isNew={form.mode === "add"}
          years={openYears(form.mode === "edit" ? form.init.year : undefined)}
          suggestions={[]}
          onCancel={() => setForm(null)}
          onSave={onFormSave}
        />
      </div>
    );
  } else if (evs.length === 0) {
    body = (
      <div className="flex flex-col items-start gap-2.5 p-4">
        <span className="text-body leading-[1.5] text-muted-foreground">
          No event chain to {targetYear} yet. A chain is the sequence of events that would take you from today to this future.
        </span>
        {!readOnly && (
          <div className="flex gap-1.5">
            <Button
              variant="primary"
              size="sm"
              onClick={() => regenerate().catch(() => setNote("The AI couldn't build this chain. Try again."))}
            >
              Build with AI
            </Button>
            <Button variant="ghost" size="sm" onClick={startAdd}>
              + Add first event
            </Button>
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col px-4 py-3">
        <Node label={`Today · ${startYear}`} dark />
        {evs.map((e, i) => {
          const yearStart = i === 0 || evs[i - 1].year !== e.year;
          const on = sel === e.id;
          const linkable = !!linking && canLink(evs, linking, e.id);
          const linked = !!linking && (evs[linkingIdx]?.links ?? []).includes(e.id);
          const links = e.links.filter((l) => idx.has(l));
          return (
            <React.Fragment key={e.id}>
              <Arrow color={color} />
              {yearStart && <div className="mb-1 font-mono text-2xs font-semibold text-brand-dark">{e.year}</div>}
              <div
                role="button"
                tabIndex={0}
                aria-pressed={linking ? linked : on}
                onClick={() => {
                  if (linking) {
                    if (linkable) commit(toggleLink(evs, linking, e.id));
                    return;
                  }
                  setSel(on ? null : e.id);
                  setConfirmDel(null);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    (ev.currentTarget as HTMLElement).click();
                  }
                }}
                className="flex flex-col gap-1.5 rounded-[10px] bg-white p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
                style={{
                  cursor: linking ? (linkable ? "pointer" : "not-allowed") : "pointer",
                  border: on ? `1.5px solid ${color}` : linkable ? `1.5px dashed ${linked ? color : "#9CA3AF"}` : "1px solid #E5E7EB",
                  opacity: linking && !linkable && linking !== e.id ? 0.45 : 1,
                }}
              >
                <div className="flex items-start gap-2">
                  <span className="mt-px inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-2xs font-bold text-white" style={{ background: color }}>
                    {i + 1}
                  </span>
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="text-body font-semibold leading-[1.35] text-brand-dark">{e.title}</span>
                    <ChainStepBadge basis={e.basis} />
                  </span>
                  {linking && linkable && (
                    <span className="flex-shrink-0 text-meta font-semibold" style={{ color: linked ? color : "#9CA3AF" }}>
                      {linked ? "✓ Linked" : "Link"}
                    </span>
                  )}
                </div>

                {links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pl-7">
                    <span className="text-meta text-text-3">Also leads to</span>
                    {links.map((l) => (
                      <span key={l} className="inline-flex max-w-full items-center gap-1 rounded-full border border-dashed border-text-3 bg-white py-px pl-1.5 pr-1 text-meta text-text-1">
                        <b style={{ color }}>{(idx.get(l) ?? 0) + 1}</b>
                        <span className="max-w-[160px] truncate">{evs[idx.get(l) ?? -1]?.title}</span>
                        {!readOnly && !linking && (
                          <button
                            title="Remove this link"
                            aria-label={`Unlink from event ${(idx.get(l) ?? 0) + 1}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              commit(toggleLink(evs, e.id, l));
                            }}
                            className="px-0.5 text-text-3 hover:text-danger"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {on && !linking && (
                  <div className="flex flex-col gap-2 pl-7" onClick={(ev) => ev.stopPropagation()}>
                    {e.why && (
                      <div className="text-ui leading-[1.5] text-text-1">
                        <span className="text-text-3">Leads on because </span>
                        {e.why}
                      </div>
                    )}
                    {!readOnly &&
                      (confirmDel === e.id ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12px] text-danger">Remove this event and its links?</span>
                          <Button variant="dangerGhost" size="sm" onClick={() => remove(e.id)}>
                            Remove
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setConfirmDel(null)}>
                            Keep
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          <Button variant="ghost" size="sm" disabled={i === 0} title="Swap with the previous event" onClick={() => commit(swapWithNeighbour(evs, e.id, -1))}>
                            ↑ Earlier
                          </Button>
                          <Button variant="ghost" size="sm" disabled={i === evs.length - 1} title="Swap with the next event" onClick={() => commit(swapWithNeighbour(evs, e.id, 1))}>
                            ↓ Later
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setForm({ mode: "edit", init: e })}>
                            Edit
                          </Button>
                          <Button variant="ghost" size="sm" disabled={i === evs.length - 1} title="Link to later events it also leads to" onClick={() => setLinking(e.id)}>
                            Link
                          </Button>
                          <Button variant="dangerGhost" size="sm" onClick={() => setConfirmDel(e.id)}>
                            Remove
                          </Button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
        <Arrow color={color} />
        <Node label={`End state · ${targetYear}`} sub={scenario.tagline} color={color} />
        {!readOnly && !linking && (
          <button onClick={startAdd} className="mt-3 rounded-[10px] border border-dashed border-border-strong py-2 text-ui text-text-3 hover:border-border-strong">
            + Add event
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[14px] border border-border bg-subtle">
      <div className="h-1 flex-shrink-0" style={{ background: color }} />
      <div className="flex flex-shrink-0 items-start justify-between gap-2 border-b border-hairline bg-white px-4 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-title-sm font-semibold text-brand-dark">{scenario.name}</div>
          <div className="eyebrow mt-[3px]">Event chain to {targetYear}</div>
        </div>
        <Button variant="ghost" size="sm" onClick={onFlipBack}>
          ↺ View postcard
        </Button>
      </div>

      {linking && (
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-hairline bg-white px-4 py-2 text-[12px] text-brand-dark">
          <span className="flex-1">
            <b>Linking from event {linkingIdx + 1}.</b> Click later events it also leads to; click again to unlink.
          </span>
          <Button variant="dark" size="sm" onClick={() => setLinking(null)}>
            Done
          </Button>
        </div>
      )}
      {note && <div className="flex-shrink-0 bg-warning-bg px-4 py-1.5 text-xs text-warning-strong">{note}</div>}

      <div className="scroll-y min-h-0 flex-1 overflow-y-auto">{body}</div>

      <div className="flex flex-shrink-0 items-center gap-2 border-t border-hairline bg-white px-4 py-2">
        <span className="text-meta text-text-3">
          {evs.length} event{evs.length === 1 ? "" : "s"} · {linkCount} extra link{linkCount === 1 ? "" : "s"}
        </span>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onOpenStoryline}>
          Open full storyline →
        </Button>
      </div>
    </div>
  );
}

function Arrow({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="flex justify-center py-1" style={{ color }}>
      <svg width="10" height="16" viewBox="0 0 10 16">
        <line x1="5" y1="0" x2="5" y2="10" stroke="currentColor" strokeWidth="2" />
        <path d="M0 9L5 16L10 9z" fill="currentColor" />
      </svg>
    </div>
  );
}

function Node({ label, sub, dark, color }: { label: string; sub?: string | null; dark?: boolean; color?: string }) {
  return (
    <div
      className={`flex flex-col gap-0.5 rounded-[10px] px-3 py-2 ${dark ? "bg-brand-dark text-white" : "border-[1.5px] bg-white"}`}
      style={dark ? undefined : { borderColor: color }}
    >
      <span className="font-mono text-2xs font-semibold uppercase tracking-[0.06em]" style={dark ? undefined : { color }}>
        {label}
      </span>
      {sub && <span className="text-body font-semibold leading-[1.3] text-brand-dark">{sub}</span>}
    </div>
  );
}
