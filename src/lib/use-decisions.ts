"use client";

// Decision layer client hook (design/2026-10-05/01-shared-decision-layer/PROMPTS.md, Prompt 4
// — `useDecisions`). Lives flat under src/lib/ rather than a src/hooks/ directory: this
// codebase has no such directory and only one other standalone hook file
// (src/lib/use-navigate.ts) — matched here, not invented fresh. Data fetching is the same ad
// hoc useEffect+useState+server-action-call pattern every other page uses (there is no
// useSWR/useQuery-style abstraction anywhere in this codebase); cross-component invalidation
// is the same same-tab `fm:*-updated` window.CustomEvent convention store.tsx and
// page-signals.tsx already use, not the mockup's window.DecisionStore/localStorage (which has
// no real-app counterpart) and not Supabase Realtime. Realtime was added for Matrix v2 in
// 0041_matrix_v2_realtime.sql, then that migration was emptied out again (commit 457633f)
// pending verification that Postgres Realtime actually enforces each table's RLS
// per-subscriber on this project (0041's own retracted content flagged this as unverified —
// no Docker/dashboard access in that session to confirm it). Until that's resolved, adding
// action_cards/route_moves to the supabase_realtime publication would carry the same
// unverified cross-project exposure risk, so this migration (0042_decision_layer.sql)
// deliberately does not touch that publication — live updates here are same-tab only, exactly
// like every other entity in this app today. Revisit once Matrix v2's realtime question is
// resolved; the .channel()/postgres_changes shape to copy is at src/lib/store.tsx:955-963.
import * as React from "react";
import {
  actOnActionCard,
  createRouteMoves,
  getDecisionsData,
  reviewDiscoveredEvent,
  setEventLever,
  setStrategyRevisionStatus,
  setStrategyTarget,
  type DecisionsData,
  type RouteMoveDraft,
} from "@/lib/actions/decisions";
import { setInitiativeStatus } from "@/lib/actions/initiatives";
import { suggestInitiatives } from "@/lib/actions/ai-suggest-initiatives";

const EVENT_NAME = "fm:decisions-updated";

function dispatchUpdated(projectId: string) {
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { projectId } }));
}

export interface UseDecisionsResult {
  data: DecisionsData | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setTarget: (scenarioId: string, userId: string | null) => Promise<void>;
  setLever: (eventId: string, lever: "shape" | "influence" | "watch" | null) => Promise<void>;
  actOnCard: (
    cardId: string,
    status: "accepted" | "deferred" | "dismissed" | "pending",
    userId: string | null,
    options?: { ownerId?: string | null; dueOn?: string | null }
  ) => Promise<void>;
  // Resolves to the id of the event it created (confirmed / sent_to_signals), else null.
  reviewDiscovery: (discoveryId: string, status: "confirmed" | "sent_to_signals" | "rejected" | "pending", userId: string | null) => Promise<string | null>;
  setRevision: (revisionId: string, status: "applied" | "dismissed") => Promise<void>;
  createRoute: (scenarioId: string, moves: RouteMoveDraft[]) => Promise<void>;
  actOnInitiative: (initiativeId: string, status: "approved" | "dismissed" | null, scenarioId: string) => Promise<void>;
  // Returns how many new initiatives were actually added — the Strategy page's "Suggest more"
  // button uses this (not a boolean) to know when to switch to "No more for now", same as the
  // reference's own `const n = await api.suggestInitiatives(...); if (!n) setExhausted(true)`.
  suggestMoreInitiatives: (scenarioId: string) => Promise<number>;
}

export function useDecisions(projectId: string | null): UseDecisionsResult {
  const [data, setData] = React.useState<DecisionsData | null>(null);
  const [loading, setLoading] = React.useState(false);
  // Guards against a project switch while a fetch is in flight — without checking this right
  // before committing state, a slow fetch for the project just switched AWAY from can resolve
  // after the new project's own fetch and silently overwrite its Monitoring/Strategy/Home data.
  const projectIdRef = React.useRef(projectId);
  React.useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  const refreshFor = React.useCallback(async (id: string) => {
    setLoading(true);
    try {
      const result = await getDecisionsData(id);
      if (projectIdRef.current !== id) return;
      setData(result);
    } catch (err) {
      console.error("[use-decisions] failed to load decisions data", err);
    } finally {
      if (projectIdRef.current === id) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!projectId) {
      setData(null);
      return;
    }
    refreshFor(projectId);
  }, [projectId, refreshFor]);

  React.useEffect(() => {
    if (!projectId) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId === projectId) refreshFor(projectId);
    };
    window.addEventListener(EVENT_NAME, onUpdated);
    return () => window.removeEventListener(EVENT_NAME, onUpdated);
  }, [projectId, refreshFor]);

  const refresh = React.useCallback(async () => {
    if (projectId) await refreshFor(projectId);
  }, [projectId, refreshFor]);

  const setTarget = React.useCallback(
    async (scenarioId: string, userId: string | null) => {
      if (!projectId) return;
      await setStrategyTarget(projectId, scenarioId, userId);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const setLever = React.useCallback(
    async (eventId: string, lever: "shape" | "influence" | "watch" | null) => {
      if (!projectId) return;
      await setEventLever(projectId, eventId, lever);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const actOnCard = React.useCallback(
    async (
      cardId: string,
      status: "accepted" | "deferred" | "dismissed" | "pending",
      userId: string | null,
      options?: { ownerId?: string | null; dueOn?: string | null }
    ) => {
      if (!projectId) return;
      await actOnActionCard(projectId, cardId, status, userId, options);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const createRoute = React.useCallback(
    async (scenarioId: string, moves: RouteMoveDraft[]) => {
      if (!projectId) return;
      await createRouteMoves(projectId, scenarioId, moves);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const reviewDiscovery = React.useCallback(
    async (discoveryId: string, status: "confirmed" | "sent_to_signals" | "rejected" | "pending", userId: string | null) => {
      if (!projectId) return null;
      // Confirming inserts a real event; undoing a confirmed discovery deletes it again
      // (reviewDiscoveredEvent). Either way the Signals page's own store needs to hear about
      // it via the same fm:events-updated convention (src/lib/store.tsx) to refresh without a
      // reload — checked against the pre-call status since "pending" alone doesn't say which.
      const before = data?.inbox.find((d) => d.id === discoveryId)?.dc_status;
      const madeEvent = (s: string | undefined) => s === "confirmed" || s === "sent_to_signals";
      const { createdEventId } = await reviewDiscoveredEvent(projectId, discoveryId, status, userId);
      dispatchUpdated(projectId);
      if (madeEvent(status) || (status === "pending" && madeEvent(before))) {
        window.dispatchEvent(new CustomEvent("fm:events-updated", { detail: { projectId } }));
      }
      return createdEventId;
    },
    [projectId, data]
  );

  const setRevision = React.useCallback(
    async (revisionId: string, status: "applied" | "dismissed") => {
      if (!projectId) return;
      await setStrategyRevisionStatus(projectId, revisionId, status);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const actOnInitiative = React.useCallback(
    async (initiativeId: string, status: "approved" | "dismissed" | null, scenarioId: string) => {
      if (!projectId) return;
      await setInitiativeStatus(projectId, initiativeId, status, scenarioId);
      dispatchUpdated(projectId);
    },
    [projectId]
  );

  const suggestMoreInitiatives = React.useCallback(
    async (scenarioId: string) => {
      if (!projectId) return 0;
      const { added } = await suggestInitiatives(projectId, scenarioId);
      if (added > 0) dispatchUpdated(projectId);
      return added;
    },
    [projectId]
  );

  return { data, loading, refresh, setTarget, setLever, actOnCard, reviewDiscovery, setRevision, createRoute, actOnInitiative, suggestMoreInitiatives };
}
