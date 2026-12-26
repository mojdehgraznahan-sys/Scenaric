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
//
// Matrix v4 (design/matrix_v4_drag/PLAN.md, 2026-12-26): MatrixV4 replaces MatrixV2. Forces are
// placed by dragging (store.setMatrixPlacementDrag → place_force_drag, 0068). The v3 wiring
// went with MXAssess: the strategic-choice ticks, the lazy force check and ranking-question
// drafting, and the first-open draftStrategicChoices call (onboarding still drafts choices for
// Strategy). The force check moves to Signals. MatrixV2.tsx stays only for the pieces MatrixV4
// reuses (axis cards, four futures) until the clean-up step.

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import type { Navigate } from "@/lib/use-navigate";
import { checkAxisIndependence, type IndependenceResult } from "@/lib/actions/ai-matrix";
import { AXES_LOCKED } from "@/lib/matrix-mapping";
import { eventCategory } from "@/components/signals/pole";
import { mxQuadrantOf } from "@/lib/matrix-v3-mapping";
import type { MxForce, MxEvent } from "./matrix-parts";
import { MatrixV4, type Mx4Api, type Mx4Placement } from "./MatrixV4";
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

  // matrix_placements_v covers dragged, v3, v2 and the old star-rating backfill (confirmed=false)
  // alike; MatrixV4 only needs the position, the direction and whether it's confirmed.
  const placements: Mx4Placement[] = React.useMemo(
    () => store.matrixPlacements.map((p) => ({ sigId: p.signalId, x: p.x, y: p.y, plausible: p.plausible, confirmed: p.confirmed })),
    [store.matrixPlacements]
  );

  const [selectedForceId, setSelectedForceId] = React.useState<string | null>(focusId ?? null);
  const [reaxisOpen, setReaxisOpen] = React.useState(false);
  const [reaxisReplace, setReaxisReplace] = React.useState<string | null>(null);
  const [buildOpen, setBuildOpen] = React.useState(false);

  const api: Mx4Api = React.useMemo(
    () => ({
      placeDrag: async (sigId, x, y, plausible) => {
        if (!store.activeProjectId) return;
        await store.setMatrixPlacementDrag(store.activeProjectId, sigId, x, y, plausible);
      },
      setAxes: async (ids) => {
        if (!store.activeProjectId) return;
        try {
          await store.setMatrixAxes(store.activeProjectId, ids);
        } catch (err) {
          if (err instanceof Error && err.message === AXES_LOCKED) {
            setReaxisReplace(null);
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
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `store` itself isn't reference-stable across renders; the specific fields used are already listed
    [store.activeProjectId, store.setMatrixPlacementDrag, store.setMatrixAxes, store.setMatrixHeadline]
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

  // Ask AI's Matrix scoping (store.matrixAskAiContext). Without this, "Why is this signal a
  // critical uncertainty?" and "Are my two selected axes truly independent?" stay greyed out
  // forever — same select/clear contract page-monitoring.tsx uses for its own context.
  const { setMatrixAskAiContext } = store;
  const selectedTitle = signals.find((f) => f.id === selectedForceId)?.title ?? null;
  const selectedPlacement = store.matrixPlacements.find((p) => p.signalId === selectedForceId);
  const selectedQuadrant = selectedPlacement?.confirmed ? mxQuadrantOf(selectedPlacement) : null;
  const axisPairKey = displayedAxes.map((id) => `${id}:${signals.find((f) => f.id === id)?.title ?? ""}`).join("|");
  React.useEffect(() => {
    setMatrixAskAiContext({
      selectedDot: selectedForceId && selectedTitle ? { signalId: selectedForceId, title: selectedTitle, quadrant: selectedQuadrant } : null,
      topAxisPair: displayedAxes
        .map((id) => ({ signalId: id, title: signals.find((f) => f.id === id)?.title ?? "" }))
        .filter((a) => a.title),
      axesLocked: hasScenarios,
    });
    // Keyed on values, not the arrays/objects themselves, which are fresh on most renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setMatrixAskAiContext, selectedForceId, selectedTitle, selectedQuadrant, axisPairKey, hasScenarios]);
  React.useEffect(() => () => setMatrixAskAiContext(null), [setMatrixAskAiContext]);

  const effectiveFocal = store.project.focal_question;

  return (
    <div className="flex flex-1 flex-col overflow-hidden p-5">
      <div className="scroll-y flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-card p-[18px] shadow-card">
        <ScenarioContextHeader view="matrix" className="mb-3.5 flex-shrink-0 p-0" />
        <MatrixV4
          signals={signals}
          events={events}
          placements={placements}
          onSelectForce={setSelectedForceId}
          axes={displayedAxes}
          headlines={store.axisHeadlines}
          focal={effectiveFocal}
          horizon={store.project.horizon}
          api={api}
          lockAxes={hasScenarios}
          onReaxis={(replaceId) => {
            setReaxisReplace(replaceId ?? null);
            setReaxisOpen(true);
          }}
          onBuildScenarios={() => (hasScenarios ? navigate("/futures") : setBuildOpen(true))}
          buildLabel={hasScenarios ? "View your futures →" : undefined}
          onNavigate={navigate}
          initialSelected={focusId ?? undefined}
        />
      </div>

      <ReAxisModal open={reaxisOpen} onClose={() => setReaxisOpen(false)} navigate={navigate} builtAxes={builtAxisIds} replaceId={reaxisReplace} />
      <BuildScenariosModal open={buildOpen} onClose={() => setBuildOpen(false)} navigate={navigate} independence={independence} />
    </div>
  );
}
