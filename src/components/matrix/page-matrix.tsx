"use client";

// Matrix v2 (design/handoff/2026-10-01/CLAUDE_CODE_MATRIX_V2_PROMPTS.md, Prompts 4-5) — thin
// host around the verbatim-ported MatrixV2. Replaces the old drag-to-place/star-rating UI
// (DndContext, Dot, dotState, BucketRail, CriticalUncertaintyRow, IndependenceAssessment,
// ScenarioPreview, MethodologyInfo — all removed) with the real two-question placement flow,
// backed by store.tsx's matrixPlacements/scenarioAxisIds/axisHeadlines (place_force/set_axes,
// 0040_matrix_v2_placement_and_axis_functions.sql) — no more temporary in-memory `api`.
//
// lockAxes/onReaxis/onBuildScenarios route to the EXISTING ReAxisModal/BuildScenariosModal
// unchanged (neither modal's own code changes here) — both read store.criticalUncertainties
// directly, so this host keeps that field synced to the live `scenarioAxisIds` pick exactly as
// the old page-matrix.tsx did, and keeps running the same real checkAxisIndependence AI check
// (feeding BuildScenariosModal's `independence` prop) rather than inventing a new gate.
//
// MatrixV2 got one small addition on top of the verbatim port: an `initialSelected` prop, so
// the `/matrix?focus=<id>` deep link (Signals page's "+ Add to Matrix") still pre-selects that
// force — see MatrixV2.tsx's own comment on that prop.
//
// Matrix v3 (design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md, Prompts 3/5) adds the
// strategic-choice half: `choices` from store.strategicChoices, api.setChoices, placements
// carrying choiceIds/bet, setPlacement routed to place_force_v3, and the first-open call to
// draftStrategicChoices for a project that has none yet.
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import type { Navigate } from "@/lib/use-navigate";
import { checkAxisIndependence, type IndependenceResult } from "@/lib/actions/ai-matrix";
import { AXES_LOCKED } from "@/lib/matrix-mapping";
import { eventCategory } from "@/components/signals/pole";
import { draftStrategicChoices } from "@/lib/actions/ai-choices";
import { isForceCheckStale } from "@/lib/force-shape";
import { MatrixV2, type MxForce, type MxEvent, type MxPlacement, type MxApi, type MxChoice, type MxForceCheck } from "./MatrixV2";
import { BuildScenariosModal, ReAxisModal } from "./modals";
import { ScenarioContextHeader } from "../storyline/scenario-context-header";

export function PageMatrix({ navigate }: { navigate: Navigate }) {
  const store = useStore();
  const searchParams = useSearchParams();
  // Dot id *is* the signal id (see store.tsx's toMatrixDot), so this matches MxForce ids directly.
  const focusId = searchParams.get("focus");

  const signals: MxForce[] = React.useMemo(
    () => store.signals.map((s) => ({ id: s.id, title: s.title, body: s.body, category: s.category, poles: [s.poleA, s.poleB] as [string, string] })),
    [store.signals]
  );
  const events: MxEvent[] = React.useMemo(
    () =>
      store.events.map((e) => ({
        id: e.id,
        title: e.title,
        body: e.body,
        category: eventCategory(e, store.signals),
        status: e.status,
        date: e.date,
        likelihood: e.likelihood,
        impact: e.impact,
        wildcard: e.wildcard,
        precursor: e.precursor,
        source: e.source,
        indicatorId: e.indicatorId,
        links: e.links.map((l) => ({ sigId: l.signalId, side: l.side })),
      })),
    [store.events, store.signals]
  );

  // store.matrixPlacements already covers both real (confirmed) placements and the migration
  // backfill (confirmed=false, at the old matrix_dots position) — matrix_placements_v is the
  // single source of truth now, nothing to merge in from store.matrixDots here.
  const placements: MxPlacement[] = React.useMemo(
    () => store.matrixPlacements.map((p) => ({ sigId: p.signalId, x: p.x, y: p.y, impactAns: p.impactAnswer, plausible: p.plausible, confirmed: p.confirmed, choiceIds: p.choiceIds, bet: p.bet })),
    [store.matrixPlacements]
  );
  // Archived choices are included deliberately: MXStakes still lists them (greyed, "(removed)")
  // for any force whose placement references one, while MXAssess filters them out of the chips.
  const choices: MxChoice[] = React.useMemo(
    () => store.strategicChoices.map((c) => ({ id: c.id, title: c.title, detail: c.detail, archived: c.archived })),
    [store.strategicChoices]
  );

  // The force-qualification gate. A verdict is only shown while it still describes the force's
  // CURRENT wording — editing a force re-opens its own question, and showing the old verdict in
  // the gap between the edit and the re-check would be stating something already false.
  const forceChecks: Record<string, MxForceCheck> = React.useMemo(() => {
    const byId = new Map(signals.map((f) => [f.id, f]));
    const out: Record<string, MxForceCheck> = {};
    for (const [signalId, check] of Object.entries(store.forceChecks)) {
      const force = byId.get(signalId);
      if (!force || isForceCheckStale(check, force.title, force.poles[0] ?? "", force.poles[1] ?? "")) continue;
      out[signalId] = {
        verdict: check.verdict,
        source: check.source,
        reason: check.reason,
        proposed: check.proposed,
        evidenceFor: check.evidenceFor,
        dismissed: check.dismissed,
      };
    }
    return out;
  }, [store.forceChecks, signals]);

  // Qualify lazily, one force at a time, as each is selected: the gate matters at the moment
  // the user is asked to rank something, and running it over the whole queue up front would
  // spend a model call on forces nobody opens. qualifyForce is a cache hit unless the wording
  // changed, so a repeat selection costs one round trip and no tokens.
  const [selectedForceId, setSelectedForceId] = React.useState<string | null>(focusId ?? null);
  const qualifyingRef = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    const projectId = store.activeProjectId;
    if (!projectId || !selectedForceId || store.matrixPlacementsLoading) return;
    const force = signals.find((f) => f.id === selectedForceId);
    if (!force) return;
    // Already answered for this exact wording, or already in flight.
    if (forceChecks[selectedForceId] || qualifyingRef.current.has(selectedForceId)) return;
    qualifyingRef.current.add(selectedForceId);
    store
      .qualifyForce(projectId, selectedForceId)
      .catch((err) => console.error("[matrix] force qualification failed", err))
      .finally(() => qualifyingRef.current.delete(selectedForceId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.activeProjectId, selectedForceId, store.matrixPlacementsLoading, forceChecks, signals]);

  // Matrix v3 (Prompt 3): the first time this page opens for a project with no choices, draft
  // them. draftStrategicChoices is itself a no-op when the project already has active rows, and
  // 0054's partial unique index makes a concurrent second draft fail rather than duplicate — so
  // this is safe to fire on every mount, and the guard here is only to avoid the round-trip.
  const [draftingChoices, setDraftingChoices] = React.useState(false);
  const choicesLoaded = !store.matrixPlacementsLoading;
  React.useEffect(() => {
    if (!store.activeProjectId || !choicesLoaded || store.strategicChoices.length > 0 || draftingChoices) return;
    const projectId = store.activeProjectId;
    setDraftingChoices(true);
    draftStrategicChoices(projectId)
      .then((drafted) => {
        if (drafted.length > 0) store.refreshStrategicChoices(projectId).catch(() => {});
      })
      .catch((err) => console.error("[matrix] failed to draft strategic choices", err))
      .finally(() => setDraftingChoices(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.activeProjectId, choicesLoaded, store.strategicChoices.length]);

  const [reaxisOpen, setReaxisOpen] = React.useState(false);
  const [buildOpen, setBuildOpen] = React.useState(false);

  const api: MxApi = React.useMemo(
    () => ({
      // Matrix v3's MXAssess always sends both new answers; the v2 fields it also sends are
      // derived, and the server recomputes them from choiceIds/bet rather than trusting them.
      setPlacement: async (sigId, p, assessedEventIds) => {
        if (!store.activeProjectId) return;
        if (Array.isArray(p.choiceIds) && p.bet) {
          await store.setMatrixPlacementV3(store.activeProjectId, sigId, p.choiceIds, p.bet, assessedEventIds ?? []);
          return;
        }
        // Kept for any caller still on the v2 question set — the ported UI no longer takes
        // this path.
        if (!p.impactAns || !p.plausible) return;
        await store.setMatrixPlacement(store.activeProjectId, sigId, p.impactAns, p.plausible, assessedEventIds ?? []);
      },
      // Applying a reframe is an ordinary signal edit — the gate never writes it itself. The
      // edit makes the old verdict stale, so the effect above re-runs the check against the new
      // wording and the banner clears itself if it now passes.
      applyForceReframe: async (sigId, wording) => {
        if (!store.activeProjectId) return;
        await store.updateSignal({ id: sigId, title: wording.title, poleA: wording.poleA, poleB: wording.poleB });
        await store.qualifyForce(store.activeProjectId, sigId);
      },
      dismissForceCheck: async (sigId) => {
        if (!store.activeProjectId) return;
        await store.dismissForceCheck(store.activeProjectId, sigId);
      },
      setChoices: async (list) => {
        if (!store.activeProjectId) return;
        await store.setStrategicChoices(
          store.activeProjectId,
          // A choice the user just added carries a client-invented id; dropping it here is what
          // tells setStrategicChoices to insert rather than update (see its own diff logic).
          list.map((c) => ({ id: store.strategicChoices.some((sc) => sc.id === c.id) ? c.id : undefined, title: c.title, detail: c.detail ?? null }))
        );
      },
      setAxes: async (ids) => {
        if (!store.activeProjectId) return;
        try {
          await store.setMatrixAxes(store.activeProjectId, ids);
        } catch (err) {
          if (err instanceof Error && err.message === AXES_LOCKED) {
            setReaxisOpen(true);
            return;
          }
          console.error("[matrix] failed to set axes", err);
        }
      },
      setHeadline: async (sigId, side, eventId) => {
        if (!store.activeProjectId) return;
        await store.setMatrixHeadline(store.activeProjectId, sigId, side, eventId);
      },
      setPoles: async (sigId, [poleA, poleB]) => {
        await store.updateSignal({ id: sigId, poleA, poleB });
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `store` itself isn't reference-stable across renders; the specific fields used are already listed
    [store.activeProjectId, store.setMatrixPlacement, store.setMatrixPlacementV3, store.setStrategicChoices, store.strategicChoices, store.setMatrixAxes, store.setMatrixHeadline, store.updateSignal, store.qualifyForce, store.dismissForceCheck]
  );

  // Keep the legacy field in sync so the existing Build/Re-axis modals (which read
  // store.criticalUncertainties directly, not a prop) see the current pick.
  React.useEffect(() => {
    store.setCriticalUncertainties(store.scenarioAxisIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.scenarioAxisIds.join()]);

  // Same real AI content-correlation check as before (ai-matrix.ts), just keyed on
  // scenarioAxisIds instead of the old `critical` state — feeds BuildScenariosModal unchanged.
  const [independence, setIndependence] = React.useState<IndependenceResult | null>(null);
  React.useEffect(() => {
    const [a, b] = store.scenarioAxisIds;
    if (!a || !b || !store.activeProjectId) {
      setIndependence(null);
      return;
    }
    let cancelled = false;
    checkAxisIndependence({ projectId: store.activeProjectId, axisASignalId: a, axisBSignalId: b })
      .then((result) => {
        if (!cancelled) setIndependence(result);
      })
      .catch((err) => {
        console.error("[matrix] independence check failed", err);
        if (!cancelled) setIndependence(null);
      });
    return () => {
      cancelled = true;
    };
    // store.scenarioAxisIds is a fresh array reference on every matrix-v2 realtime tick
    // (matrix_placements/axes/axis_headlines changes) even when the actual pair of ids hasn't
    // changed — depending on the array itself re-fired this on every placement a user made
    // while the Matrix page was open, not just on an actual axis-pair change. .join() depends
    // on the ids' VALUES instead, matching the sibling effect right above this one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.scenarioAxisIds.join(), store.activeProjectId]);

  const hasScenarios = (store.scenarios || []).some((s) => !s.archived);
  // Ground truth for "what the live scenarios were actually built from" — same derivation as
  // the old page-matrix.tsx's builtAxisIds.
  const builtAxisIds = React.useMemo(() => {
    const built = (store.scenarios || []).find((s) => !s.archived && s.axisA?.signalId && s.axisB?.signalId);
    return built ? [built.axisA!.signalId as string, built.axisB!.signalId as string] : null;
  }, [store.scenarios]);
  // Once scenarios exist, the matrix displays the axes they were actually built from (and
  // routes any change through Re-axis) rather than whatever's currently staged in `axes`.
  const displayedAxes = hasScenarios && builtAxisIds ? builtAxisIds : store.scenarioAxisIds;

  const effectiveFocal = store.project.focal_question;

  return (
    <div className="flex flex-1 flex-col overflow-hidden p-5">
      <div className="scroll-y flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-card p-[18px] shadow-card">
        <ScenarioContextHeader view="matrix" className="mb-3.5 flex-shrink-0 p-0" />
        <MatrixV2
          signals={signals}
          events={events}
          placements={placements}
          choices={choices}
          choicesLoading={draftingChoices}
          forceChecks={forceChecks}
          onSelectForce={setSelectedForceId}
          axes={displayedAxes}
          headlines={store.axisHeadlines}
          focal={effectiveFocal}
          horizon={store.project.horizon}
          api={api}
          lockAxes={hasScenarios}
          onReaxis={() => setReaxisOpen(true)}
          onBuildScenarios={() => (hasScenarios ? navigate("/futures") : setBuildOpen(true))}
          buildLabel={hasScenarios ? "View Scenarios →" : undefined}
          onNavigate={navigate}
          initialSelected={focusId ?? undefined}
        />
      </div>

      <ReAxisModal open={reaxisOpen} onClose={() => setReaxisOpen(false)} navigate={navigate} builtAxes={builtAxisIds} />
      <BuildScenariosModal open={buildOpen} onClose={() => setBuildOpen(false)} navigate={navigate} independence={independence} />
    </div>
  );
}
