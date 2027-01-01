"use client";

// Signals Library v2 — event-first capture, ported from
// design/handoff/2026-09-28/Signals Library Standalone.html. Forces ("signals") show a
// tug-of-war spectrum between two named poles; events pull toward one side or sit in the
// Inbox until grouped. No flip-cards, no tabs — Suggestions/Scores (Ask AI's Find/Rank
// review queues) are restyled panels on this same page rather than separate tabs.
import { Term } from "@/components/term";
import { localToday } from "@/lib/event-dates";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { getInsight, listInsights } from "@/lib/actions/insights";
import { getSource } from "@/lib/actions/sources";
import {
  listResearchSuggestions,
  confirmResearchSuggestion,
  dismissResearchSuggestion,
  type ResearchSuggestionRow,
} from "@/lib/actions/ai-research-suggestions";
import {
  listSignalScoreProposals,
  confirmSignalScoreProposal,
  dismissSignalScoreProposal,
  confirmAllSignalScoreProposals,
  dismissAllInBatch,
  type SignalScoreProposalRow,
} from "@/lib/actions/ai-signals-rank";
import {
  suggestForceForEvent,
  draftForceFromEvent,
  createForceForEvent,
  groupInboxIntoForces,
  listForceProposals,
  confirmForceProposal,
  dismissForceProposal,
  keepSuggestedSignals,
  generateForPole,
  listEventProposals,
  confirmEventProposal,
  dismissEventProposal,
  type ForceProposalRow,
  type EventProposalRow,
} from "@/lib/actions/ai-forces";
import type { EventItem, Signal, SteepCategory } from "@/lib/types";
import { eventCategory, slPole } from "@/components/signals/pole";
import { EventDot } from "@/components/signals/spectrum";
import { ForceCard } from "@/components/signals/force-card";
import { Inbox, GroupProposals } from "@/components/signals/inbox";
import { SuggestedReview, type DraftState } from "@/components/signals/suggested-review";
import { WhatsMissing } from "@/components/signals/whats-missing";
import { wordSignalsAsQuestions } from "@/lib/actions/ai-signal-questions";
import { suggestForces } from "@/lib/actions/ai-suggest-forces";
import { draftEventsForForce } from "@/lib/actions/ai-draft-events";
import { AddEventModal, type AddEventModalPreset, type AddEventInput } from "@/components/signals/add-event-modal";
import { AddForceModal, type AddForceInput, type AddForcePreset } from "@/components/signals/add-force-modal";
import { AddEntryModal } from "@/components/signals/add-entry-modal";
import { sortEntry } from "@/lib/actions/ai-sort-entry";
import { moveSignalUnderAsEvent, rewordSignalKeepingEvent } from "@/lib/actions/signal-fixes";
import { scoreOneSignal } from "@/lib/actions/ai-signals";
import { EventDrawer } from "@/components/signals/event-drawer";
import { isForceCheckStale, type ForceCheck } from "@/lib/force-shape";
import { arePolesWeak } from "@/lib/poles";
import { StoryForcesPrompt, useStoryForcesStatus } from "@/components/project-setup/story-forces-prompt";
import { toast } from "@/lib/toast";
import { PAGE_SUBTITLE, PAGE_TITLE } from "@/components/ui/page-header";

const CATEGORIES: Array<"All" | SteepCategory> = ["All", "Social", "Technology", "Economic", "Ecological", "Political"];

// Filter-pill classes (literal strings so Tailwind JIT keeps them).
const PILL: Record<string, { active: string; inactive: string }> = {
  All: { active: "bg-brand-orange text-white border-brand-orange", inactive: "bg-white text-muted-foreground border-border" },
  Social: { active: "bg-steep-social text-white border-steep-social", inactive: "bg-[#F5F3FF] text-steep-social border-[rgba(139,92,246,0.4)]" },
  Technology: { active: "bg-steep-technology text-white border-steep-technology", inactive: "bg-info-bg text-steep-technology border-[rgba(59,130,246,0.4)]" },
  Economic: { active: "bg-steep-economic text-white border-steep-economic", inactive: "bg-success-bg text-steep-economic border-[rgba(16,185,129,0.4)]" },
  Ecological: { active: "bg-steep-ecological text-white border-steep-ecological", inactive: "bg-[#F0FDFA] text-steep-ecological border-[rgba(20,184,166,0.4)]" },
  Political: { active: "bg-steep-political text-white border-steep-political", inactive: "bg-danger-bg text-steep-political border-[rgba(239,68,68,0.4)]" },
};

const BADGE_BASE = "inline-flex items-center rounded px-[7px] py-0.5 text-2xs font-semibold uppercase tracking-[0.04em]";

export function PageSignals() {
  const store = useStore();
  const signals = store.signals;
  const events = store.events;
  const navigate = useNavigate();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Guards every refreshX below against a project switch mid-fetch — without checking this
  // right before committing state, a slow fetch for the project just switched AWAY from can
  // resolve after the new project's own fetch and silently overwrite its state with the stale
  // project's suggestions/proposals/insight count.
  const activeProjectIdRef = React.useRef(store.activeProjectId);
  React.useEffect(() => {
    activeProjectIdRef.current = store.activeProjectId;
  }, [store.activeProjectId]);

  const [filter, setFilter] = React.useState<"All" | SteepCategory>("All");
  const [openEventId, setOpenEventId] = React.useState<string | null>(null);
  const [addingEvent, setAddingEvent] = React.useState<AddEventModalPreset | null>(null);
  const [addEventOpen, setAddEventOpen] = React.useState(false);
  const [addingForce, setAddingForce] = React.useState(false);
  // "+ Add" (Phase 6): one box, sorted by the AI, handing off to the add-event or add-signal form.
  const [addEntryOpen, setAddEntryOpen] = React.useState(false);
  const [forcePreset, setForcePreset] = React.useState<AddForcePreset | null>(null);
  // "New force from this event" (inbox, or Monitoring's Send to Signals): the event the Add
  // force modal is drafting from and will link on save.
  const [newForceEvent, setNewForceEvent] = React.useState<EventItem | null>(null);
  const [pendingNewForceId, setPendingNewForceId] = React.useState<string | null>(null);
  const [addingToMatrixId, setAddingToMatrixId] = React.useState<string | null>(null);
  const showToast = React.useCallback((message: string) => toast(message), []);

  const [checkTick, setCheckTick] = React.useState(0);
  const openEvent = events.find((e) => e.id === openEventId) ?? null;
  // Chain events (a future's walk-back, tracked on Monitoring) aren't evidence waiting for a force.
  const inbox = React.useMemo(() => events.filter((e) => e.links.length === 0 && e.createdVia !== "chain"), [events]);
  const forces = filter === "All" ? signals : signals.filter((s) => s.category === filter);

  // "Is this really a force?" (moved from the Matrix, 2026-12-26). Only a verdict formed against a
  // force's current wording is shown; editing the force re-opens the question.
  const currentChecks = React.useMemo(() => {
    const out: Record<string, ForceCheck> = {};
    for (const sg of signals) {
      const c = store.forceChecks[sg.id];
      if (c && !isForceCheckStale(c, sg.title, sg.poleA ?? "", sg.poleB ?? "")) out[sg.id] = c;
    }
    return out;
  }, [store.forceChecks, signals]);

  // The signal a check says this one is really evidence for (named by exact title), if it's
  // still here: "Move it there as an event" needs it (Phase 6).
  const evidenceSignalFor = (sig: Signal) => {
    const title = currentChecks[sig.id]?.evidenceFor;
    return title ? signals.find((x) => x.id !== sig.id && x.title === title) : undefined;
  };

  // Form missing verdicts quietly, one force at a time. Rules first, then one low-effort AI call,
  // cached per wording (force-qualify-core.ts), so each force costs at most one call per real
  // edit. Forces with weak ends are skipped: the card's "name both ends" box owns that case.
  // `tried` remembers the wording each force was last tried with, so a failure isn't retried on
  // every render, only after an edit.
  const triedChecks = React.useRef<Map<string, string>>(new Map());
  const checkingRef = React.useRef(false);
  React.useEffect(() => {
    const projectId = store.activeProjectId;
    // Viewers (and everyone on the read-only sample) never trigger the AI check.
    if (!projectId || checkingRef.current || store.user.orgRole === "viewer") return;
    const next = signals.find((sg) => {
      if (currentChecks[sg.id] || arePolesWeak(sg.title, [sg.poleA, sg.poleB])) return false;
      return triedChecks.current.get(sg.id) !== [sg.title, sg.poleA, sg.poleB].join("\u241f");
    });
    if (!next) return;
    triedChecks.current.set(next.id, [next.title, next.poleA, next.poleB].join("\u241f"));
    checkingRef.current = true;
    store
      .qualifyForce(projectId, next.id)
      .catch((err) => console.error("[signals] force check failed", err))
      .finally(() => {
        checkingRef.current = false;
        // Nudge the effect to pick the next one (state changes from qualifyForce usually do;
        // a null verdict changes nothing, so re-run explicitly).
        setCheckTick((t) => t + 1);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.activeProjectId, signals, currentChecks, checkTick]);

  const inboxFiltered = filter === "All" ? inbox : inbox.filter((e) => eventCategory(e, signals) === filter);

  /* ─────────────────────────── Knowledge Base "+ Add to Signals →" ─────────────────────────── */
  // Lands here as /signals?mergeInsight={id} (page-knowledge.tsx). Prefill the Add Event
  // modal's headline with the insight's paraphrase (`text`), body with its raw quote, status
  // as observed (it already happened — that's what an insight is), and source with the
  // originating source's name — so suggestForceForEvent's debounce has a real headline to
  // match on immediately instead of waiting for the user to type one.
  React.useEffect(() => {
    const insightId = searchParams.get("mergeInsight");
    const projectIdForMerge = store.activeProjectId;
    if (!insightId || !projectIdForMerge) return;
    router.replace("/signals");
    (async () => {
      try {
        const insight = await getInsight(projectIdForMerge, insightId);
        if (!insight) return;
        const source = insight.source_id ? await getSource(projectIdForMerge, insight.source_id) : null;
        setAddingEvent({
          title: insight.text,
          body: insight.quote || insight.text,
          status: "observed",
          source: source?.name,
          insightId: insight.id,
        });
        setAddEventOpen(true);
      } catch (err) {
        console.error("[signals] failed to load insight for merge", err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  /* ─────────────────────────── Deep link: open a specific event's drawer ─────────────────────────── */
  // Lands here as /signals?openEvent={id} (Storyline's "View in Signals" card link) — same
  // read-param-then-replace pattern as mergeInsight above.
  React.useEffect(() => {
    const eventId = searchParams.get("openEvent");
    if (!eventId) return;
    router.replace("/signals");
    setOpenEventId(eventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  /* ─────────────────── Deep link: Monitoring's "Send to Signals" → New force from this event ─────────────────── */
  // Lands here as /signals?newForceFor={eventId}. The event was just created on Monitoring, so
  // it may not be in the store yet: hold the id until it shows up, then open the modal for it.
  React.useEffect(() => {
    const eventId = searchParams.get("newForceFor");
    if (!eventId) return;
    router.replace("/signals");
    setPendingNewForceId(eventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  React.useEffect(() => {
    if (!pendingNewForceId) return;
    const ev = events.find((e) => e.id === pendingNewForceId);
    if (!ev) return;
    setPendingNewForceId(null);
    if (ev.links.length === 0) setNewForceEvent(ev);
  }, [pendingNewForceId, events]);

  /* ─────────────────────────── Suggestions (research_suggestions) ─────────────────────────── */
  // "Find" prompts (Ask AI, ⌘I) stage results here — unchanged data model/logic from before the
  // rebuild, just rendered as a panel on this page instead of behind a "Suggestions" tab.
  const [researchSuggestions, setResearchSuggestions] = React.useState<ResearchSuggestionRow[]>([]);
  const [workingSuggestionId, setWorkingSuggestionId] = React.useState<string | null>(null);

  const refreshResearchSuggestions = React.useCallback(async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    const rows = await listResearchSuggestions(projectId, ["driving_forces", "find"]);
    if (activeProjectIdRef.current !== projectId) return;
    setResearchSuggestions(rows);
  }, [store.activeProjectId]);

  React.useEffect(() => {
    refreshResearchSuggestions();
  }, [refreshResearchSuggestions]);

  React.useEffect(() => {
    if (!store.activeProjectId) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId === store.activeProjectId) refreshResearchSuggestions();
    };
    window.addEventListener("fm:signals-updated", onUpdated);
    return () => window.removeEventListener("fm:signals-updated", onUpdated);
  }, [store.activeProjectId, refreshResearchSuggestions]);

  const onConfirmResearchSuggestion = async (id: string) => {
    if (!store.activeProjectId) return;
    setWorkingSuggestionId(id);
    try {
      await confirmResearchSuggestion(store.activeProjectId, id);
      await Promise.all([refreshResearchSuggestions(), store.refreshSignals(store.activeProjectId)]);
    } catch (err) {
      console.error("[signals] failed to confirm research suggestion", err);
    } finally {
      setWorkingSuggestionId(null);
    }
  };

  const onDismissResearchSuggestion = async (id: string) => {
    if (!store.activeProjectId) return;
    setWorkingSuggestionId(id);
    try {
      await dismissResearchSuggestion(store.activeProjectId, id);
      await refreshResearchSuggestions();
    } catch (err) {
      console.error("[signals] failed to dismiss research suggestion", err);
    } finally {
      setWorkingSuggestionId(null);
    }
  };

  /* ─────────────────────────── Scores (signal_score_proposals) ─────────────────────────── */
  const [scoreProposals, setScoreProposals] = React.useState<SignalScoreProposalRow[]>([]);
  const [workingProposalId, setWorkingProposalId] = React.useState<string | null>(null);
  const [workingBatchId, setWorkingBatchId] = React.useState<string | null>(null);

  const refreshScoreProposals = React.useCallback(async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    const rows = await listSignalScoreProposals(projectId);
    if (activeProjectIdRef.current !== projectId) return;
    setScoreProposals(rows);
  }, [store.activeProjectId]);

  React.useEffect(() => {
    refreshScoreProposals();
  }, [refreshScoreProposals]);

  React.useEffect(() => {
    if (!store.activeProjectId) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId === store.activeProjectId) refreshScoreProposals();
    };
    window.addEventListener("fm:signals-updated", onUpdated);
    return () => window.removeEventListener("fm:signals-updated", onUpdated);
  }, [store.activeProjectId, refreshScoreProposals]);

  const onConfirmScoreProposal = async (id: string) => {
    if (!store.activeProjectId) return;
    setWorkingProposalId(id);
    try {
      await confirmSignalScoreProposal(store.activeProjectId, id);
      await Promise.all([refreshScoreProposals(), store.refreshSignals(store.activeProjectId)]);
    } catch (err) {
      console.error("[signals] failed to confirm score proposal", err);
    } finally {
      setWorkingProposalId(null);
    }
  };

  const onDismissScoreProposal = async (id: string) => {
    if (!store.activeProjectId) return;
    setWorkingProposalId(id);
    try {
      await dismissSignalScoreProposal(store.activeProjectId, id);
      await refreshScoreProposals();
    } catch (err) {
      console.error("[signals] failed to dismiss score proposal", err);
    } finally {
      setWorkingProposalId(null);
    }
  };

  const onConfirmAllInBatch = async (batchId: string) => {
    if (!store.activeProjectId) return;
    setWorkingBatchId(batchId);
    try {
      await confirmAllSignalScoreProposals(store.activeProjectId, batchId);
      await Promise.all([refreshScoreProposals(), store.refreshSignals(store.activeProjectId)]);
    } catch (err) {
      console.error("[signals] failed to confirm score proposal batch", err);
    } finally {
      setWorkingBatchId(null);
    }
  };

  const onDismissAllInBatch = async (batchId: string) => {
    if (!store.activeProjectId) return;
    setWorkingBatchId(batchId);
    try {
      await dismissAllInBatch(store.activeProjectId, batchId);
      await refreshScoreProposals();
    } catch (err) {
      console.error("[signals] failed to dismiss score proposal batch", err);
    } finally {
      setWorkingBatchId(null);
    }
  };

  /* ─────────────────────────── Inbox → "Group into forces" (force_proposals) ─────────────────────────── */
  const [forceProposals, setForceProposals] = React.useState<ForceProposalRow[]>([]);
  const [grouping, setGrouping] = React.useState(false);
  const [groupWorkingId, setGroupWorkingId] = React.useState<string | null>(null);
  const [lastLeftoverIds, setLastLeftoverIds] = React.useState<string[]>([]);

  const refreshForceProposals = React.useCallback(async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    const rows = await listForceProposals(projectId);
    if (activeProjectIdRef.current !== projectId) return;
    setForceProposals(rows);
  }, [store.activeProjectId]);

  /* ─────────────────────────── Knowledge Base provenance banner ─────────────────────────── */
  // Total project insight count, just for the banner's "{k} of {total} insights used" line —
  // the pending-batch insight count itself comes straight from kbForceProposals below.
  const [totalInsightCount, setTotalInsightCount] = React.useState(0);
  React.useEffect(() => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    listInsights(projectId)
      .then((rows) => {
        if (activeProjectIdRef.current !== projectId) return;
        setTotalInsightCount(rows.length);
      })
      .catch((err) => console.error("[signals] failed to load insight count", err));
  }, [store.activeProjectId]);

  // deriveForcesFromInsights (ai-signals-derive.ts) always sets grounded_insight_ids on a
  // Knowledge-Base-sourced force proposal; "Group into forces" (groupInboxIntoForces) never
  // does — that's the one signal distinguishing the two origins client-side.
  // `source` (0060) says so directly; older rows fall back to "has grounding insights".
  const kbForceProposals = React.useMemo(
    () => forceProposals.filter((p) => p.source === "knowledge_base" || (p.source == null && p.grounded_insight_ids.length > 0)),
    [forceProposals]
  );
  const kbGroundedInsightIds = React.useMemo(
    () => new Set(kbForceProposals.flatMap((p) => p.grounded_insight_ids)),
    [kbForceProposals]
  );

  React.useEffect(() => {
    refreshForceProposals();
  }, [refreshForceProposals]);

  // Suggested signals (story, Knowledge Base, research, wider view) go to the review at the top;
  // "Group them all" proposals from the inbox, which carry their events, stay in the inbox.
  const reviewProposals = React.useMemo(
    () => forceProposals.filter((p) => p.kind === "new_force" && p.source !== "inbox" && p.member_links.length === 0),
    [forceProposals]
  );
  const groupProposals = React.useMemo(() => forceProposals.filter((p) => !reviewProposals.includes(p)), [forceProposals, reviewProposals]);

  const onGroupInbox = async () => {
    if (!store.activeProjectId || inbox.length === 0) return;
    setGrouping(true);
    setLastLeftoverIds([]);
    try {
      const result = await groupInboxIntoForces(store.activeProjectId, inbox.map((e) => e.id));
      setForceProposals((prev) => [...result.proposals, ...prev]);
      setLastLeftoverIds(result.leftoverEventIds);
      if (result.proposals.length === 0 && result.leftoverEventIds.length === 0) showToast("Nothing to group yet.");
    } catch (err) {
      console.error("[signals] group inbox failed", err);
      showToast("Couldn't group events. Try again.");
    } finally {
      setGrouping(false);
    }
  };

  const onConfirmForceProposal = async (p: ForceProposalRow) => {
    if (!store.activeProjectId) return;
    setGroupWorkingId(p.id);
    try {
      await confirmForceProposal(store.activeProjectId, p.id);
      setForceProposals((prev) => prev.filter((x) => x.id !== p.id));
      // Confirming drafts the force's suggested events (draftEventsForForce) — show them too.
      await Promise.all([store.refreshSignals(store.activeProjectId), store.refreshEvents(store.activeProjectId), refreshEventProposals()]);
    } catch (err) {
      console.error("[signals] confirm force proposal failed", err);
      showToast("Couldn't confirm that proposal. Try again.");
    } finally {
      setGroupWorkingId(null);
    }
  };

  const onDismissForceProposal = async (p: ForceProposalRow) => {
    if (!store.activeProjectId) return;
    setGroupWorkingId(p.id);
    try {
      await dismissForceProposal(store.activeProjectId, p.id);
      setForceProposals((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      console.error("[signals] dismiss force proposal failed", err);
    } finally {
      setGroupWorkingId(null);
    }
  };

  /* ─────────────── "✦ Suggest forces" + per-force "✦ Suggest events" (onboarding v3, Stage 4) ─────────────── */
  // Forces from the team's story, Knowledge Base and industry research together (plus at most two labelled
  // "wider view" ones), and events for a force — grounded or imagined, every one labelled. All
  // land as proposals below; nothing is ranked or placed.
  const [suggestingForces, setSuggestingForces] = React.useState(false);
  // "Your story changed on …" — re-checked after every suggestion run, which marks the story used.
  const [storyCheck, setStoryCheck] = React.useState(0);
  const storyStatus = useStoryForcesStatus(store.activeProjectId, storyCheck);
  const onSuggestForces = async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    setSuggestingForces(true);
    try {
      const r = await suggestForces(projectId);
      await refreshForceProposals();
      if (r.created === 0) showToast("No new signals to suggest right now.");
      else {
        const parts = [r.fromStory && `${r.fromStory} from your story`, r.fromKnowledgeBase && `${r.fromKnowledgeBase} from your Knowledge Base`, r.fromResearch && `${r.fromResearch} from research`, r.widerView && `${r.widerView} wider view`].filter(Boolean);
        showToast(`${r.created} suggested signal${r.created === 1 ? "" : "s"} to review (${parts.join(", ")}).`);
      }
    } catch (err) {
      console.error("[signals] suggest forces failed", err);
      showToast("Couldn't suggest signals. Try again.");
    } finally {
      setSuggestingForces(false);
      setStoryCheck((n) => n + 1);
    }
  };

  const [suggestingEventsFor, setSuggestingEventsFor] = React.useState<string | null>(null);
  const onSuggestEvents = async (sig: Signal) => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    setSuggestingEventsFor(sig.id);
    try {
      const r = await draftEventsForForce(projectId, sig.id);
      await refreshEventProposals();
      if (r.created === 0) showToast("Nothing new to suggest for this signal right now.");
    } catch (err) {
      console.error("[signals] suggest events failed", err);
      showToast("Couldn't suggest events. Try again.");
    } finally {
      setSuggestingEventsFor(null);
    }
  };

  /* ─────────────────────────── Per-pole "✦ Suggest" (event_proposals) ─────────────────────────── */
  const [eventProposals, setEventProposals] = React.useState<EventProposalRow[]>([]);
  const [busyPole, setBusyPole] = React.useState<Record<string, "a" | "b" | null>>({});

  const refreshEventProposals = React.useCallback(async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    const rows = await listEventProposals(projectId);
    if (activeProjectIdRef.current !== projectId) return;
    setEventProposals(rows);
  }, [store.activeProjectId]);

  React.useEffect(() => {
    refreshEventProposals();
  }, [refreshEventProposals]);

  /* ─────────────── Review of suggested signals: events first (design/2027-01-01, Phase 3) ─────────────── */
  const readOnly = store.user.orgRole === "viewer";
  // Events are drafted for each suggested signal as soon as it appears, a few at a time, through
  // an API route (server actions would run one after another). Cards fill in as they're ready.
  // `events_drafted_at === null` only once 0080 has run; undefined means "not possible yet".
  const [draftState, setDraftState] = React.useState<Record<string, DraftState>>({});
  const draftStarted = React.useRef(new Set<string>());
  React.useEffect(() => {
    const projectId = store.activeProjectId;
    if (!projectId || readOnly) return;
    const todo = reviewProposals.filter((p) => p.events_drafted_at === null && !draftStarted.current.has(p.id));
    if (todo.length === 0) return;
    for (const p of todo) draftStarted.current.add(p.id);
    setDraftState((prev) => ({ ...prev, ...Object.fromEntries(todo.map((p) => [p.id, "drafting" as const])) }));
    const queue = [...todo];
    const worker = async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const id = p.id;
        try {
          const res = await fetch(`/api/projects/${projectId}/force-proposals/${id}/draft-events`, { method: "POST" });
          const body = await res.json().catch(() => null);
          if (!res.ok || !body) throw new Error(body?.error ?? `HTTP ${res.status}`);
          if (activeProjectIdRef.current !== projectId) return;
          setEventProposals((prev) => [...prev.filter((x) => x.force_proposal_id !== id), ...(body.proposals as EventProposalRow[])]);
          setForceProposals((prev) => prev.map((x) => (x.id === id ? { ...x, events_drafted_at: body.draftedAt ?? new Date().toISOString() } : x)));
          setDraftState((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          });
        } catch (err) {
          console.error("[signals] drafting events for a suggested signal failed", id, err);
          setDraftState((prev) => ({ ...prev, [id]: "failed" }));
        }
      }
    };
    void Promise.all([worker(), worker(), worker()]);
  }, [reviewProposals, store.activeProjectId, readOnly]);

  /* ─────────────── "What are you missing?" (design/2027-01-01, Phase 5) ─────────────── */
  // Through an API route: it searches the web for up to a minute, and server actions would hold
  // up keeping and removing suggestions meanwhile. `auto` is the one automatic run after the
  // first signals are kept; the server does nothing if it already ran for this project.
  const [checkingMissing, setCheckingMissing] = React.useState(false);
  const [missingNote, setMissingNote] = React.useState<string | null>(null);
  const runWhatsMissing = async (auto: boolean) => {
    const projectId = store.activeProjectId;
    if (!projectId || readOnly) return;
    setCheckingMissing(true);
    setMissingNote(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/whats-missing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error(typeof body?.error === "string" ? body.error : "");
      if (activeProjectIdRef.current !== projectId || body.skipped) return;
      if (body.created > 0) {
        await refreshForceProposals();
        const found = `Found ${body.created} thing${body.created === 1 ? "" : "s"} you might be missing. ${body.created === 1 ? "It's" : "They're"} in the review at the top.`;
        setMissingNote(found);
        showToast(found);
      } else if (!auto) setMissingNote("Nothing obvious is missing right now.");
    } catch (err) {
      console.error("[signals] what's missing check failed", err);
      const m = err instanceof Error ? err.message : "";
      if (!auto) setMissingNote(m && m.length < 200 ? m : "Couldn't check what's missing. Try again.");
    } finally {
      setCheckingMissing(false);
    }
  };

  const [keepingIds, setKeepingIds] = React.useState<Set<string>>(new Set());
  const onKeepSuggested = async (ids: string[]) => {
    const projectId = store.activeProjectId;
    if (!projectId || ids.length === 0) return;
    setKeepingIds((prev) => new Set(Array.from(prev).concat(ids)));
    try {
      const r = await keepSuggestedSignals(projectId, ids);
      if (!r.ok) showToast(r.error);
      else if (r.kept > 0) {
        const kept = r.kept === 1 ? "Signal kept, with its events." : `${r.kept} signals kept, with their events.`;
        showToast(r.failed > 0 ? `${kept} ${r.failed} couldn't be kept. Try those again.` : kept);
      }
      await Promise.all([refreshForceProposals(), refreshEventProposals(), store.refreshSignals(projectId), store.refreshEvents(projectId)]);
      // The first review is done: look once for what's missing (the server skips it if it ran).
      if (r.ok && r.kept > 0 && reviewProposals.every((p) => ids.includes(p.id))) void runWhatsMissing(true);
    } catch (err) {
      console.error("[signals] keep suggested signals failed", err);
      showToast("Couldn't keep those signals. Try again.");
    } finally {
      setKeepingIds((prev) => new Set(Array.from(prev).filter((id) => !ids.includes(id))));
    }
  };
  const onRemoveSuggested = async (p: ForceProposalRow) => {
    await onDismissForceProposal(p);
    setEventProposals((prev) => prev.filter((x) => x.force_proposal_id !== p.id));
  };

  const [wording, setWording] = React.useState(false);
  const unworded = signals.filter((s) => !s.question).length;
  const onWordAsQuestions = async () => {
    const projectId = store.activeProjectId;
    if (!projectId) return;
    setWording(true);
    try {
      const r = await wordSignalsAsQuestions(projectId);
      if (!r.ok) showToast(r.error);
      else {
        await store.refreshSignals(projectId);
        if (r.worded === 0) showToast("Nothing to word right now.");
      }
    } finally {
      setWording(false);
    }
  };

  const onGenerateForPole = async (sig: Signal, side: "a" | "b") => {
    if (!store.activeProjectId) return;
    setBusyPole((b) => ({ ...b, [sig.id]: side }));
    try {
      const result = await generateForPole(store.activeProjectId, sig.id, side);
      if (!result.sufficientEvidence) {
        showToast(`No credible event found toward "${slPole(sig, side)}" within your horizon.`);
      } else {
        setEventProposals((prev) => [...result.proposals, ...prev]);
      }
    } catch (err) {
      console.error("[signals] generate for pole failed", err);
      showToast("Couldn't suggest events. Try again.");
    } finally {
      setBusyPole((b) => ({ ...b, [sig.id]: null }));
    }
  };

  const onAcceptEventProposal = async (p: EventProposalRow) => {
    if (!store.activeProjectId) return;
    try {
      await confirmEventProposal(store.activeProjectId, p.id);
      setEventProposals((prev) => prev.filter((x) => x.id !== p.id));
      await store.refreshEvents(store.activeProjectId);
    } catch (err) {
      console.error("[signals] confirm event proposal failed", err);
      showToast("Couldn't add that event. Try again.");
    }
  };

  const onDismissEventProposal = async (p: EventProposalRow) => {
    if (!store.activeProjectId) return;
    try {
      await dismissEventProposal(store.activeProjectId, p.id);
      setEventProposals((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      console.error("[signals] dismiss event proposal failed", err);
    }
  };

  /* ─────────────────────────── Add Event / Add Force / drawer ─────────────────────────── */
  const onSuggestForce = React.useCallback(
    async (input: { title: string; body: string }) => {
      if (!store.activeProjectId) return null;
      return suggestForceForEvent(store.activeProjectId, input);
    },
    [store.activeProjectId]
  );

  const onSubmitAddEvent = async (input: AddEventInput): Promise<EventItem> => {
    if (!store.activeProjectId) throw new Error("No active project.");
    return store.createEvent({
      projectId: store.activeProjectId,
      title: input.title,
      description: input.body || undefined,
      category: input.category,
      status: input.status,
      occurredOn: input.occurredOn,
      windowLabel: input.windowLabel,
      source: input.source ?? undefined,
      likelihood: input.likelihood,
      impact: input.impact,
      createdVia: input.insightId ? "insight" : undefined,
      insightId: input.insightId,
      links: input.target ? [{ signalId: input.target.sigId, side: input.target.side }] : [],
    });
  };

  const onAddForce = async (input: AddForceInput) => {
    const projectId = store.activeProjectId;
    if (!projectId) throw new Error("No active project.");
    if (newForceEvent && input.side) {
      // One request creates the force and links the event, so the event can't be left behind.
      const { signalId } = await createForceForEvent({
        projectId,
        eventId: newForceEvent.id,
        side: input.side,
        title: input.title,
        category: input.category,
        poleA: input.poleA,
        poleB: input.poleB,
        body: input.body,
      });
      setNewForceEvent(null);
      await Promise.all([store.refreshSignals(projectId), store.refreshEvents(projectId)]);
      showToast("Signal created and the event linked to it.");
      // Same background scoring every new force gets (store.createSignal).
      scoreOneSignal(projectId, signalId)
        .then(() => store.refreshSignals(projectId))
        .catch((err) => console.error("[signals] auto-score failed for new force", err));
      return;
    }
    await store.createSignal({
      projectId,
      category: input.category,
      source: "Manual",
      title: input.title,
      question: input.question ?? null,
      poleA: input.poleA,
      poleB: input.poleB,
      body: input.body,
    });
    showToast("Signal added.");
  };

  const onSuggestForInbox = React.useCallback(
    (ev: EventItem) => {
      if (!store.activeProjectId) return Promise.resolve(null);
      return suggestForceForEvent(store.activeProjectId, { title: ev.title, body: ev.body });
    },
    [store.activeProjectId]
  );
  const onDraftForce = React.useCallback(
    async (eventId: string) => {
      if (!store.activeProjectId) throw new Error("No active project.");
      return draftForceFromEvent(store.activeProjectId, eventId);
    },
    [store.activeProjectId]
  );

  const onLinkEvent = (eventId: string, signalId: string, side: "a" | "b") => {
    store.linkEvent(eventId, signalId, side).catch((err) => {
      console.error("[signals] failed to link event", err);
      showToast("Couldn't update that link. Try again.");
    });
  };

  const onUnlinkEvent = (eventId: string, signalId: string) => {
    store.unlinkEvent(eventId, signalId).catch((err) => {
      console.error("[signals] failed to unlink event", err);
      showToast("Couldn't unlink that event. Try again.");
    });
  };

  const onMarkHappened = (eventId: string) => {
    store
      .updateEvent({ id: eventId, status: "observed", occurredOn: localToday(), likelihood: null })
      .catch((err) => {
        console.error("[signals] failed to mark event happened", err);
        showToast("Couldn't update that event. Try again.");
      });
  };

  // Same "score-first-if-needed" safety the old page had for "+ Add to Matrix": a scored
  // signal already has a dot (getMatrixData auto-positions it); an unscored one needs scoring
  // first so the user never lands on the Matrix without the signal actually being there.
  const onPlaceOnMatrix = async (s: Signal) => {
    if (s.impact != null && s.uncertainty != null) {
      navigate(`/matrix?focus=${s.id}`);
      return;
    }
    if (!store.activeProjectId) return;
    setAddingToMatrixId(s.id);
    try {
      await store.scoreSignal(store.activeProjectId, s.id);
      navigate(`/matrix?focus=${s.id}`);
    } catch (err) {
      console.error("[signals] failed to score signal for Place on matrix", err);
      showToast("Couldn't add to Matrix. Try again.");
    } finally {
      setAddingToMatrixId(null);
    }
  };

  // Nothing loaded yet and still fetching either list — until then, an empty list isn't empty.
  const initialLoading = (store.signalsLoading || store.eventsLoading) && signals.length === 0 && events.length === 0;

  return (
    <div className="scroll-y flex-1 overflow-y-auto p-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-[18px] shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className={PAGE_TITLE}>Signals</h1>
            <div className={PAGE_SUBTITLE}>
              Add what&apos;s happening, or what could. Each <Term id="event">event</Term> pulls on a <Term id="force">signal</Term>, and every signal can go{" "}
              <Term id="poles">two ways</Term>.
            </div>
          </div>
          <div className="flex flex-shrink-0 gap-2">
            <Button variant="soft" size="sm" disabled={suggestingForces} className={cn(suggestingForces && "animate-pulse")} onClick={onSuggestForces}>
              {suggestingForces ? "Suggesting…" : "✦ Suggest signals"}
            </Button>
            {/* One way in (Phase 6): the AI sorts signal from event. Experienced users can still
                add a signal directly. */}
            <button
              type="button"
              onClick={() => {
                setForcePreset(null);
                setAddingForce(true);
              }}
              className="self-center border-0 bg-transparent px-1 text-xs text-muted-foreground underline-offset-2 hover:text-brand-dark hover:underline"
            >
              Add a signal directly
            </button>
            <Button variant="primary" size="sm" onClick={() => setAddEntryOpen(true)}>
              + Add
            </Button>
          </div>
        </div>

        {store.user.orgRole !== "viewer" && <StoryForcesPrompt status={storyStatus} variant="line" busy={suggestingForces} onFind={() => void onSuggestForces()} />}

        {kbForceProposals.length > 0 && (
          <div className="rounded-[10px] border border-border bg-bg px-3.5 py-2.5 text-ui leading-[1.5] text-muted-foreground">
            <span className="font-medium text-brand-dark">From your Knowledge Base:</span>{" "}
            {kbForceProposals.length} signal{kbForceProposals.length === 1 ? "" : "s"} drawn from {kbGroundedInsightIds.size} of {totalInsightCount}{" "}
            insights are waiting for review below. Check the wording before you place them on the matrix.
            {totalInsightCount > kbGroundedInsightIds.size && (
              <>
                {" "}
                <button onClick={() => navigate("/knowledge")} className="border-0 bg-transparent p-0 text-brand-orange underline-offset-2 hover:underline">
                  {totalInsightCount - kbGroundedInsightIds.size} insight{totalInsightCount - kbGroundedInsightIds.size === 1 ? "" : "s"} not used yet →
                </button>
              </>
            )}
          </div>
        )}

        <SuggestedReview
          proposals={reviewProposals}
          events={eventProposals.filter((e) => e.force_proposal_id)}
          drafting={draftState}
          horizon={store.project.horizon || null}
          readOnly={readOnly}
          keepingIds={keepingIds}
          onKeep={(ids) => void onKeepSuggested(ids)}
          onRemove={(p) => void onRemoveSuggested(p)}
          onRemoveEvent={(e) => void onDismissEventProposal(e)}
        />

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((c) => {
            const active = filter === c;
            return (
              <button
                key={c}
                onClick={() => setFilter(c)}
                className={cn("rounded-full border px-3 py-[5px] text-xs font-medium", active ? PILL[c].active : PILL[c].inactive)}
              >
                {c}
              </button>
            );
          })}
          <span className="ml-auto flex flex-wrap items-center gap-3 text-meta text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <EventDot ev={{ status: "observed", wildcard: false }} />
              Happened
            </span>
            <span className="inline-flex items-center gap-1.5">
              <EventDot ev={{ status: "possible", wildcard: false }} />
              Could happen
            </span>
            <span className="inline-flex items-center gap-1.5">
              <EventDot ev={{ status: "possible", wildcard: true }} />
              <Term id="wildcard">Wildcard</Term>
            </span>
          </span>
        </div>

        {/* First load: show only this line — not alongside the Inbox's "Every event is tied to a
            force." and "No forces in this category yet.", which read as real empty states. */}
        {initialLoading && <div className="text-center text-xs text-muted-foreground">Loading your signals…</div>}

        {!initialLoading && (
        <Inbox
          items={inboxFiltered}
          total={inbox.length}
          signals={signals}
          onOpen={setOpenEventId}
          onSuggest={onSuggestForInbox}
          onAttach={(eventId, signalId, side) => store.linkEvent(eventId, signalId, side)}
          onNewForce={setNewForceEvent}
          onGroup={onGroupInbox}
          grouping={grouping}
        >
          {(groupProposals.length > 0 || lastLeftoverIds.length > 0) && (
            <GroupProposals
              proposals={groupProposals}
              signals={signals}
              events={events}
              leftoverEventIds={lastLeftoverIds}
              workingId={groupWorkingId}
              onConfirm={onConfirmForceProposal}
              onDismiss={onDismissForceProposal}
            />
          )}
        </Inbox>
        )}

        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="whitespace-nowrap text-sm font-semibold">Signals · {forces.length}</span>
          <span className="text-xs text-text-3">Each signal can go two ways. Events show which way it&apos;s being pulled.</span>
          {!readOnly && unworded > 0 && (
            <Button variant="ghost" size="sm" className={cn("ml-auto", wording && "animate-pulse")} disabled={wording} onClick={() => void onWordAsQuestions()}>
              {wording ? "Wording…" : `✦ Word ${unworded === 1 ? "it" : `${unworded}`} as ${unworded === 1 ? "a question" : "questions"}`}
            </Button>
          )}
        </div>
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
          {forces.map((s) => (
            <ForceCard
              key={s.id}
              sig={s}
              events={events}
              proposals={eventProposals.filter((p) => p.signal_id === s.id)}
              busySide={busyPole[s.id] ?? null}
              onOpen={setOpenEventId}
              onAdd={(side) => {
                setAddingEvent(side ? { sigId: s.id, side } : {});
                setAddEventOpen(true);
              }}
              onGenerate={(side) => onGenerateForPole(s, side)}
              onAcceptProposal={onAcceptEventProposal}
              onDismissProposal={onDismissEventProposal}
              onMatrix={addingToMatrixId === s.id ? undefined : () => onPlaceOnMatrix(s)}
              onSavePoles={async (poles) => {
                await store.updateSignal({ id: s.id, poleA: poles[0], poleB: poles[1] });
              }}
              onSuggestEvents={() => onSuggestEvents(s)}
              suggestingEvents={suggestingEventsFor === s.id}
              forceCheck={currentChecks[s.id] && currentChecks[s.id].verdict !== "force" && !currentChecks[s.id].dismissed ? currentChecks[s.id] : undefined}
              onUseReframe={async () => {
                const c = currentChecks[s.id];
                if (!c?.proposed || !store.activeProjectId) return;
                await store.updateSignal({ id: s.id, title: c.proposed.title, poleA: c.proposed.poleA, poleB: c.proposed.poleB });
                await store.qualifyForce(store.activeProjectId, s.id);
              }}
              onKeepForce={async () => {
                if (store.activeProjectId) await store.dismissForceCheck(store.activeProjectId, s.id);
              }}
              evidenceSignal={evidenceSignalFor(s)}
              onMoveUnder={async (side) => {
                const target = evidenceSignalFor(s);
                const projectId = store.activeProjectId;
                if (!target || !projectId) return;
                const r = await moveSignalUnderAsEvent(projectId, s.id, target.id, side);
                if (!r.ok) return showToast(r.error);
                await Promise.all([store.refreshSignals(projectId), store.refreshEvents(projectId)]);
                showToast(
                  `Moved under "${target.question ?? target.title}" as an event.` +
                    (r.inboxed > 0 ? ` ${r.inboxed} of its events ${r.inboxed === 1 ? "is" : "are"} in the inbox to tie to a signal.` : "")
                );
              }}
              onRewordKeeping={async (side) => {
                const c = currentChecks[s.id];
                const projectId = store.activeProjectId;
                if (!c?.proposed || !projectId) return;
                const r = await rewordSignalKeepingEvent(projectId, s.id, c.proposed, side);
                if (!r.ok) return showToast(r.error);
                await Promise.all([store.refreshSignals(projectId), store.refreshEvents(projectId)]);
                await store.qualifyForce(projectId, s.id);
                showToast("Reworded. Your original wording is now its first event.");
              }}
            />
          ))}
        </div>
        {!initialLoading && forces.length === 0 && <div className="text-ui text-text-3">No signals in this category yet.</div>}

        {!initialLoading && signals.length > 0 && (
          <WhatsMissing
            covered={new Set([...signals.map((s) => s.category), ...reviewProposals.map((p) => p.category).filter((c): c is SteepCategory => !!c)])}
            checking={checkingMissing}
            note={missingNote}
            readOnly={readOnly}
            onCheck={() => void runWhatsMissing(false)}
          />
        )}

        {/* Suggestions/Scores (Ask AI's Find/Rank review queues) sit below Forces, not above —
            they populate a beat after first paint (a separate fetch each), and rendering them
            above the primary content caused the whole page to visibly jump/reflow downward
            the instant they arrived, reading as if the view had switched. */}
        {researchSuggestions.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl border border-warning-border bg-warning-bg p-3.5">
            <span className="eyebrow">Suggestions · {researchSuggestions.length}</span>
            {researchSuggestions.map((s) => (
              <div key={s.id} className="rounded-[9px] border border-warning-border bg-white px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-body font-semibold text-brand-dark">{s.title}</div>
                    <div className="eyebrow mt-0.5 flex items-center gap-1.5">
                      <span className="rounded bg-subtle px-1.5 py-0.5 font-medium text-text-2">{s.category ? "Broad signal" : "Local signal"}</span>
                      <span>{s.category ?? s.actor_type}</span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{s.body}</div>
                    {s.citation_url && (
                      <a href={s.citation_url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-meta text-brand-orange">
                        {s.citation_title || s.citation_url}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-shrink-0 gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => onDismissResearchSuggestion(s.id)} disabled={workingSuggestionId === s.id}>
                      Dismiss
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => onConfirmResearchSuggestion(s.id)} disabled={workingSuggestionId === s.id}>
                      Confirm
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {scoreProposals.length > 0 && (
          <div className="flex flex-col gap-3.5 rounded-xl border border-warning-border bg-warning-bg p-3.5">
            <span className="eyebrow">Scores</span>
            {Object.entries(
              scoreProposals.reduce<Record<string, SignalScoreProposalRow[]>>((acc, p) => {
                (acc[p.batch_id] ??= []).push(p);
                return acc;
              }, {})
            ).map(([batchId, rows]) => (
              <div key={batchId} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="eyebrow">
                    {rows[0].dimension === "impact" ? "Impact" : "Uncertainty"} proposals · {rows.length}
                  </span>
                  <div className="flex gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => onDismissAllInBatch(batchId)} disabled={workingBatchId === batchId}>
                      Dismiss all
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => onConfirmAllInBatch(batchId)} disabled={workingBatchId === batchId}>
                      Confirm all
                    </Button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  {rows.map((p) => {
                    const signal = signals.find((s) => s.id === p.signal_id);
                    return (
                      <div
                        key={p.id}
                        className={cn(
                          "rounded-[9px] border px-3 py-2 text-xs",
                          p.low_confidence || p.disagrees_with_user_classification ? "border-warning-border bg-white" : "border-border bg-white"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-body font-semibold text-brand-dark">{signal?.title ?? "Unknown signal"}</span>
                              <span className={cn(BADGE_BASE, "bg-hairline text-text-2")}>
                                {p.dimension === "impact" ? `Impact ${p.proposed_impact}` : p.proposed_uncertainty}
                              </span>
                              {p.low_confidence && <span className={cn(BADGE_BASE, "bg-brand-orangeLight text-brand-orange700")}>Low confidence</span>}
                              {p.disagrees_with_user_classification && (
                                <span className={cn(BADGE_BASE, "bg-brand-orangeLight text-brand-orange700")}>Disagrees with you</span>
                              )}
                            </div>
                            <p className="mt-1 text-muted-foreground">{p.rationale}</p>
                            {p.disagrees_with_user_classification && <p className="mt-0.5 text-brand-orange700">{p.disagrees_with_user_classification}</p>}
                          </div>
                          <div className="flex flex-shrink-0 gap-1.5">
                            <Button variant="ghost" size="sm" onClick={() => onDismissScoreProposal(p.id)} disabled={workingProposalId === p.id}>
                              Dismiss
                            </Button>
                            <Button variant="primary" size="sm" onClick={() => onConfirmScoreProposal(p.id)} disabled={workingProposalId === p.id}>
                              Confirm
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {openEvent && (
        <EventDrawer ev={openEvent} signals={signals} onClose={() => setOpenEventId(null)} onLink={onLinkEvent} onUnlink={onUnlinkEvent} onMarkHappened={onMarkHappened} />
      )}

      <AddEventModal
        open={addEventOpen}
        onOpenChange={setAddEventOpen}
        signals={signals}
        preset={addingEvent}
        onSuggestForce={onSuggestForce}
        onSubmit={onSubmitAddEvent}
        onAdded={(ev) => showToast(ev.links.length > 0 ? "Event added." : "Added to the inbox.")}
        industry={store.project.industry}
      />
      <AddEntryModal
        open={addEntryOpen}
        onOpenChange={setAddEntryOpen}
        signals={signals}
        industry={store.project.industry || null}
        onSort={(entry) => {
          const projectId = store.activeProjectId;
          if (!projectId) return Promise.resolve({ ok: false as const, error: "Open a project first." });
          return sortEntry(projectId, entry);
        }}
        onAsEvent={(e) => {
          setAddingEvent({ title: e.title, body: e.body || undefined, ...(e.sigId && e.side ? { sigId: e.sigId, side: e.side } : {}) });
          setAddEventOpen(true);
        }}
        onAsSignal={(preset) => {
          setForcePreset(preset);
          setAddingForce(true);
        }}
      />
      <AddForceModal
        open={addingForce || !!newForceEvent}
        onOpenChange={(o) => {
          setAddingForce(o && !newForceEvent);
          if (!o) {
            setNewForceEvent(null);
            setForcePreset(null);
          }
        }}
        preset={newForceEvent ? null : forcePreset}
        onAdd={onAddForce}
        forEvent={newForceEvent ? { id: newForceEvent.id, title: newForceEvent.title, category: newForceEvent.category } : null}
        onDraft={onDraftForce}
        industry={store.project.industry}
      />

    </div>
  );
}
