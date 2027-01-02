"use client";

// Scenaric.ai global store — React Context replacing the prototype's StoreProvider.
// Backend build order §14 item 1: `authed`/`user` and `projects`/`project` are now
// Supabase-backed (real auth + the projects table); everything else in this store is
// still localStorage-simulated, to be migrated in later build-order steps.

import { getSampleProject, type SampleProject } from "@/lib/actions/sample";
import { eventDateLabel } from "@/lib/event-dates";
import * as React from "react";
import { createClient } from "./supabase/client";
import type { CurrentUser } from "./actions/me";
import type { OrgRole } from "./supabase/types";
import {
  listProjects,
  renameProject as renameProjectAction,
  duplicateProject as duplicateProjectAction,
  setProjectArchived,
  deleteProject as deleteProjectAction,
  type ProjectRow,
} from "./actions/projects";
import {
  listSignals,
  createSignal as createSignalAction,
  updateSignal as updateSignalAction,
  deleteSignal as deleteSignalAction,
  type SignalRow,
  type SignalOrigin,
} from "./actions/signals";
import { scoreOneSignal } from "./actions/ai-signals";
import {
  listEventsWithLinks,
  createEvent as createEventAction,
  updateEvent as updateEventAction,
  deleteEvent as deleteEventAction,
  linkEvent as linkEventAction,
  unlinkEvent as unlinkEventAction,
  type EventWithLinks,
  type EventRow,
} from "./actions/events";
import { listIndicatorsForProject } from "./actions/indicators";
import { getMatrixData, updateMatrixDotPosition as updateMatrixDotPositionAction, type MatrixDotData } from "./actions/matrix";
import { getStepAccess } from "./actions/step-access";
import type { StepAccess } from "./step-access";
import { reclassifySignal } from "./actions/ai-matrix";
import {
  getMatrixV2Data,
  placeForceDrag,
  setScenarioAxes,
  setAxisHeadline as setAxisHeadlineAction,
  type MatrixPlacementRow,
  type Plausible,
} from "./actions/matrix-v2";
import { listStrategicChoices, setStrategicChoices as setStrategicChoicesAction, type StrategicChoice } from "./actions/choices";
import { dismissForceCheck as dismissForceCheckAction } from "./actions/force-checks";
import { qualifyForce as qualifyForceAction } from "./actions/ai-force-qualify";
import type { ForceCheck } from "./force-shape";
import type { MxQuadrant } from "./matrix-v3-mapping";
import { dragPlacement } from "./matrix-v4-mapping";
import { buildScenarios as buildScenariosAction, type AxisInput } from "./actions/ai-scenarios";
import { getScenarios, setScenarioArchived, type ScenarioWithAxes } from "./actions/scenarios";
import type {
  Project,
  ProjectSummary,
  Signal,
  SteepCategory,
  EventItem,
  EventLink,
  Quadrant,
  MatrixDot,
  Scenario,
} from "./types";

const { useState, useEffect, useCallback, useMemo, createContext, useContext } = React;

export function usePersistentState<T>(key: string, initial: T) {
  const [val, setVal] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);

  // Read persisted value once, after mount (keeps SSR/first-render output stable).
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) setVal(JSON.parse(stored));
    } catch {}
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Persist + broadcast on change (only once hydrated, to avoid clobbering storage
  // with the initial value before we've read it).
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
      window.dispatchEvent(new CustomEvent("fm:persist", { detail: { key, val } }));
    } catch {}
  }, [key, val, hydrated]);

  // Stay in sync with other hook instances bound to the same key.
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail || detail.key !== key) return;
      setVal((prev) => (JSON.stringify(prev) === JSON.stringify(detail.val) ? prev : detail.val));
    };
    window.addEventListener("fm:persist", onSync);
    return () => window.removeEventListener("fm:persist", onSync);
  }, [key]);

  return [val, setVal] as const;
}

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  avatarColor: string;
  // Effective role in the org in scope (a super admin in view-as is "owner") — see /me.
  orgRole: OrgRole | "";
  isSuperAdmin: boolean;
  viewingOrg: { id: string; name: string } | null;
  // The workspace's company name, or null for a workspace still named "{name}'s workspace".
  company: string | null;
}

const EMPTY_USER: User = { id: "", name: "", email: "", role: "", initials: "?", avatarColor: "", orgRole: "", isSuperAdmin: false, viewingOrg: null, company: null };
function toProjectSummary(row: ProjectRow): ProjectSummary {
  return {
    id: row.id,
    name: row.name,
    focal_question: row.focal_question,
    horizon: row.horizon,
    industry: row.industry ?? "", // "" = not chosen yet (0060)
    summary: row.summary,
    created: row.created_at,
    stepsComplete: row.steps_complete,
    lastEdited: row.updated_at,
    archived: row.archived,
  };
}

function toSignal(row: SignalRow): Signal {
  return {
    id: row.id,
    category: row.category,
    source: row.source,
    title: row.title,
    // Undefined (not just null) until 0080 has run.
    question: row.question ?? null,
    // Pre-migration rows haven't been visited yet — the migration backfills a placeholder
    // (pole_a "Doesn't happen", pole_b = title), but a freshly-inserted row that skipped the
    // Add Force form for some reason falls back the same honest way here rather than crashing.
    poleA: row.pole_a ?? "Doesn't happen",
    poleB: row.pole_b ?? row.title,
    body: row.body,
    impact: row.impact,
    uncertainty: row.uncertainty,
    createdAt: row.created_at,
  };
}


function toEventItem(row: EventWithLinks, indicatorId: string | null): EventItem {
  return {
    id: row.id,
    category: row.category,
    body: row.description ?? "",
    status: row.status,
    wildcard: row.is_wildcard,
    // Exactly as entered: "14 Mar 2026", or the window typed in (event-dates.ts).
    date: eventDateLabel(row),
    title: row.title,
    impact: row.impact,
    likelihood: row.likelihood,
    source: row.source,
    indicatorId,
    precursor: row.precursor,
    insightId: row.insight_id,
    createdVia: row.created_via,
    links: row.links,
  };
}

function toMatrixDot(d: MatrixDotData): MatrixDot {
  return {
    id: d.signalId,
    sigId: d.signalId,
    x: d.x,
    y: d.y,
    label: d.label,
    color: d.color,
    category: d.signal.category,
    bucket: d.bucket,
  };
}

function toScenario(row: ScenarioWithAxes): Scenario {
  return {
    id: row.id,
    name: row.name,
    quadrant: row.quadrant,
    color: row.color || "#9CA3AF",
    tagline: row.tagline || "",
    summary: row.summary || "",
    narrative: row.narrative || "",
    archived: row.archived,
    reaxedAt: row.reaxedAt ? new Date(row.reaxedAt).getTime() : undefined,
    narrativeEditedByUser: row.narrativeEditedByUser,
    logic: row.logic || undefined,
    plausible: row.plausible ?? undefined,
    implausibilityNote: row.implausibilityNote || undefined,
    axisA: row.axisA,
    axisB: row.axisB,
  };
}

export interface Store {
  authed: boolean;
  authLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  // inviteToken: signing up from an /invite/[token] link joins the inviting org (0057's
  // handle_new_user) instead of creating a personal workspace.
  signUp: (email: string, password: string, opts?: { inviteToken?: string; name?: string }) => Promise<{ error: string | null; needsEmailConfirmation?: boolean }>;
  /** Re-reads the signed-in user (e.g. after they change their name in Settings › Team). */
  refreshUser: () => Promise<void>;
  /** "Forgot password?": emails a reset link. Never says whether the account exists. */
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  /** Sets a new password for the signed-in user (reset page, Settings › Your profile). */
  updatePassword: (password: string, opts?: { signOutOtherDevices?: boolean }) => Promise<{ error: string | null }>;
  /** Signs out and clears what this browser kept for the user. With redirectTo, also reloads there
   * so nothing from the session stays in memory; without it (invite page) the page stays put. */
  signOut: (opts?: { redirectTo?: string }) => Promise<void>;
  accountType: string;
  setAccountType: (v: string) => void;
  user: User;
  project: Project;
  setProject: (v: Project) => void;
  projects: ProjectSummary[];
  projectsLoading: boolean;
  // The shared, read-only sample project (Kettlebrook Coffee), or null before it's created.
  sampleProject: SampleProject | null;
  // True while the sample is the open project: every page is then read-only (user.orgRole is
  // reported as "viewer"), and nothing writes or calls the AI.
  isSampleProject: boolean;
  /** Re-reads the project list (e.g. after onboarding creates or completes a project). */
  refreshProjects: () => Promise<void>;
  renameProject: (id: string, name: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  archiveProject: (id: string) => Promise<void>;
  restoreProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  activeProjectId: string | null;
  setActiveProjectId: (v: string | null) => void;
  signals: Signal[];
  signalsLoading: boolean;
  refreshSignals: (projectId: string) => Promise<void>;
  createSignal: (input: {
    projectId: string;
    category: SteepCategory;
    source: string;
    title: string;
    question?: string | null;
    poleA: string;
    poleB: string;
    body?: string;
    impact?: number | null;
    uncertainty?: "Low" | "Medium" | "High" | null;
    origin?: SignalOrigin;
    groundedInsightIds?: string[];
  }) => Promise<Signal>;
  updateSignal: (input: {
    id: string;
    title?: string;
    body?: string;
    category?: SteepCategory;
    source?: string;
    poleA?: string;
    poleB?: string;
    impact?: number | null;
    uncertainty?: "Low" | "Medium" | "High" | null;
  }) => Promise<Signal>;
  deleteSignal: (id: string) => Promise<void>;
  events: EventItem[];
  eventsLoading: boolean;
  refreshEvents: (projectId: string) => Promise<void>;
  createEvent: (input: {
    projectId: string;
    title: string;
    description?: string;
    category?: SteepCategory | null;
    status: "observed" | "possible";
    isWildcard?: boolean;
    occurredOn?: string | null;
    windowLabel?: string | null;
    impact?: number | null;
    likelihood?: "Low" | "Medium" | "High" | null;
    precursor?: string | null;
    source?: string | null;
    createdVia?: "manual" | "news_match" | "ai" | "insight";
    insightId?: string | null;
    links: EventLink[];
  }) => Promise<EventItem>;
  updateEvent: (input: {
    id: string;
    title?: string;
    description?: string;
    category?: SteepCategory | null;
    status?: "observed" | "possible";
    isWildcard?: boolean;
    occurredOn?: string | null;
    windowLabel?: string | null;
    impact?: number | null;
    likelihood?: "Low" | "Medium" | "High" | null;
    precursor?: string | null;
    source?: string | null;
  }) => Promise<EventRow>;
  deleteEvent: (id: string) => Promise<void>;
  linkEvent: (eventId: string, signalId: string, side: "a" | "b") => Promise<void>;
  unlinkEvent: (eventId: string, signalId: string) => Promise<void>;
  scoreSignal: (projectId: string, signalId: string) => Promise<void>;
  matrixDots: MatrixDot[];
  setMatrixDots: (v: MatrixDot[]) => void;
  matrixDotsLoading: boolean;
  pendingScoringCount: number;
  pendingScoringIds: string[];
  refreshMatrixData: (projectId: string) => Promise<void>;
  updateMatrixDotPosition: (projectId: string, signalId: string, x: number, y: number) => Promise<void>;
  // Matrix v2 (design/handoff/2026-10-01/CLAUDE_CODE_MATRIX_V2_PROMPTS.md) — the two-question
  // placement, server-computed by place_force (0040_matrix_v2_placement_and_axis_functions.sql).
  // Separate from matrixDots/updateMatrixDotPosition above (the old drag model), kept alongside
  // it until matrix_dots is dropped per the prompt file's own Prompt 6 gate.
  matrixPlacements: MatrixPlacementRow[];
  matrixPlacementsLoading: boolean;
  // [x_signal_id, y_signal_id] (position-ordered, nulls filtered) from the project's active
  // `axes` row — NOT a new table; see 0039/0040's comments for why Matrix v2 reuses `axes`
  // instead of a separate scenario_axes table.
  scenarioAxisIds: string[];
  axisHeadlines: Record<string, string>;
  // Matrix v3 (design/matrix_v3_handoff) — the project's strategic choices, archived ones
  // included so a placement referencing a removed choice can still render it.
  strategicChoices: StrategicChoice[];
  // The Matrix's force-qualification gate (0055). Keyed by signal id. A force only gets a
  // verdict once it's been selected, so this is sparse by design.
  forceChecks: Record<string, ForceCheck>;
  /** Which steps are open yet (step-access.ts). Null while loading, and on the read-only sample,
   *  where everything is open. */
  stepAccess: StepAccess | null;
  refreshStepAccess: (projectId?: string) => Promise<void>;
  /** Runs (or refreshes) the verdict for one force. Cheap on a cache hit — see qualifyForce. */
  qualifyForce: (projectId: string, signalId: string) => Promise<void>;
  dismissForceCheck: (projectId: string, signalId: string) => Promise<void>;
  // Matrix v4: a drag. Optimistic — the circle moves at once, then takes the server's row; a
  // failed save puts it back where it was and rethrows so the caller can say so. plausible is
  // the settled end for a force on the left ("I can call it"), null for "not sure yet".
  setMatrixPlacementDrag: (projectId: string, signalId: string, x: number, y: number, plausible: Plausible | null) => Promise<void>;
  // Optimistic: the submitted list is shown immediately, then reconciled against the rows the
  // server actually wrote (which carry the real ids for anything just added). Rolls back on
  // error so a failed save can't leave a phantom choice ticked on a force.
  setStrategicChoices: (projectId: string, choices: { id?: string; title: string; detail?: string | null }[]) => Promise<void>;
  // Re-reads the list after the AI drafter has written it (page-matrix.tsx's first-open draft),
  // so the chips appear without waiting on the realtime tick.
  refreshStrategicChoices: (projectId: string) => Promise<void>;
  // Throws an Error with message AXES_LOCKED ("axes_locked") when the project already has
  // scenarios — callers should catch that specific message and route to the re-axis flow.
  setMatrixAxes: (projectId: string, ids: string[]) => Promise<void>;
  setMatrixHeadline: (projectId: string, signalId: string, side: "a" | "b", eventId: string) => Promise<void>;
  selectedDot: string;
  setSelectedDot: (v: string) => void;
  // Storyline's Ask AI drawer (ask-ai.tsx, context="storyline") lives in AppShell, a sibling
  // of the page content — this is how it learns which scenario + highlighted path (the
  // currently-selected node's ancestors/descendants) page-storyline.tsx currently has, for
  // the "Validate this chain"/"Explain this chain" tasks. nodeTitleById covers every node in
  // the current chain (not just the highlighted subset) so task results can show real titles
  // instead of raw node ids.
  storylineAskAiContext: { scenarioId: string; nodeIds: string[]; nodeTitleById: Record<string, string> } | null;
  setStorylineAskAiContext: (v: { scenarioId: string; nodeIds: string[]; nodeTitleById: Record<string, string> } | null) => void;
  // Narrative's own Ask AI scoping — simpler than Storyline's (no node-highlight concept on
  // this page), kept as its own context rather than overloading storylineAskAiContext's
  // nodeIds/nodeTitleById shape, which is specifically about chain-path highlighting.
  narrativeAskAiContext: { scenarioId: string; hasImplications: boolean } | null;
  setNarrativeAskAiContext: (v: { scenarioId: string; hasImplications: boolean } | null) => void;
  // Strategy's own Ask AI scoping — "Stress-test this option" needs selectedOption (set while
  // the detail modal is open), "Why is this not robust here?" needs selectedCell (set by
  // clicking one option x scenario robustness dot in the grid); "Suggest a hedge" needs
  // neither, just store.activeProjectId. Both null (or the whole context null, off the
  // Strategy page) simply disables the tasks that need them, same convention as Storyline's
  // needsPath/pathEmpty gating.
  strategyAskAiContext: {
    selectedOption: { id: string; name: string } | null;
    selectedCell: { optionId: string; optionName: string; scenarioId: string; scenarioName: string } | null;
  } | null;
  setStrategyAskAiContext: (
    v: {
      selectedOption: { id: string; name: string } | null;
      selectedCell: { optionId: string; optionName: string; scenarioId: string; scenarioName: string } | null;
    } | null
  ) => void;
  // Monitoring's own Ask AI scoping — "Explain this event's likelihood" needs selectedEvent,
  // set by clicking one tracked-event row on the Monitoring page (toggle: clicking the same
  // row again deselects). The other three tasks need nothing but store.activeProjectId, same
  // convention as Strategy's "Suggest a hedge".
  monitoringAskAiContext: { selectedEvent: { id: string; title: string } | null } | null;
  setMonitoringAskAiContext: (v: { selectedEvent: { id: string; title: string } | null } | null) => void;
  // Matrix's own Ask AI scoping, set by page-matrix.tsx from the force selected in MatrixV2 —
  // "Why is this signal a critical uncertainty?" needs selectedDot (that force's id/title and
  // its v3 quadrant, null while unplaced); "Are my two selected
  // axes truly independent?" needs topAxisPair to have exactly 2 entries. The other four tasks
  // need neither, just store.activeProjectId, same convention as Strategy's "Suggest a hedge".
  matrixAskAiContext: {
    selectedDot: { signalId: string; title: string; quadrant: MxQuadrant | null } | null;
    topAxisPair: { signalId: string; title: string }[];
    axesLocked: boolean;
  } | null;
  setMatrixAskAiContext: (
    v: {
      selectedDot: { signalId: string; title: string; quadrant: MxQuadrant | null } | null;
      topAxisPair: { signalId: string; title: string }[];
      axesLocked: boolean;
    } | null
  ) => void;
  scenarios: Scenario[];
  scenariosLoading: boolean;
  setScenarios: (v: Scenario[]) => void;
  refreshScenarios: (projectId: string) => Promise<void>;
  /** Refetch the current Matrix (placements, active axes, headlines, choices, force checks). */
  reloadMatrix: (projectId: string) => Promise<void>;
  archiveScenario: (scenarioId: string, archived: boolean) => Promise<void>;
  buildScenarios: (input: {
    projectId: string;
    axisA: AxisInput;
    axisB: AxisInput;
    independenceState: "independent" | "correlated" | "uncertain";
    independenceRationale?: string[];
    requestedNames?: Partial<Record<Quadrant, string>>;
  }) => Promise<void>;
  criticalUncertainties: string[];
  setCriticalUncertainties: (v: string[]) => void;
  navCollapsed: boolean;
  setNavCollapsed: (v: boolean) => void;
}

const NO_PROJECT: Project = { name: "", role: "Owner", focal_question: "", horizon: "", industry: "", summary: "", created: "" };

const StoreContext = createContext<Store | null>(null);

export const useStore = () => {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within a StoreProvider");
  return ctx;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);

  // ---- Auth (real, Supabase) ----
  const [authed, setAuthed] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUserState] = useState<User>(EMPTY_USER);

  useEffect(() => {
    let cancelled = false;

    // GET /me (src/app/api/me/route.ts) is the single place that turns a session into a
    // display-ready user (id/name/email/role/initials/avatar_color) — this hydration just
    // consumes it, rather than deriving those fields itself, so there's one source of truth.
    const hydrateFromSession = async (sessionUserId: string | null) => {
      if (!sessionUserId) {
        if (!cancelled) {
          setAuthed(false);
          setUserState(EMPTY_USER);
        }
        return;
      }
      try {
        const res = await fetch("/api/me");
        if (!res.ok) throw new Error(`Request failed (${res.status}).`);
        const me: CurrentUser = await res.json();
        if (cancelled) return;
        setAuthed(true);
        setUserState({
          id: me.id,
          name: me.name,
          email: me.email,
          role: me.role,
          initials: me.initials,
          avatarColor: me.avatar_color,
          orgRole: me.orgRole,
          isSuperAdmin: me.isSuperAdmin,
          viewingOrg: me.viewingOrg,
          company: me.company,
        });
      } catch (err) {
        if (cancelled) return;
        console.error("[store] failed to load current user", err);
        // The session itself is real (sessionUserId is set) even though the profile fetch
        // failed — stay authed rather than bouncing the user out over a transient error.
        setAuthed(true);
      }
    };

    supabase.auth.getUser().then(({ data }) => {
      hydrateFromSession(data.user?.id ?? null).finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      hydrateFromSession(session?.user.id ?? null);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error: error?.message || null };
    },
    [supabase]
  );

  const signUp = useCallback(
    async (email: string, password: string, opts?: { inviteToken?: string; name?: string; company?: string }) => {
      const inviteToken = opts?.inviteToken;
      const name = opts?.name?.trim();
      const company = opts?.company?.trim();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // Invitees join an existing org with its projects — skip onboarding's new-project flow.
          emailRedirectTo: `${window.location.origin}/auth/callback${inviteToken ? "?next=/projects" : ""}`,
          // handle_new_user (0076) puts the name on the profile and names the workspace after the company.
          data: { ...(name ? { name } : {}), ...(company ? { company } : {}), ...(inviteToken ? { invite_token: inviteToken } : {}) },
        },
      });
      // Email confirmation is on: signUp succeeds but returns no session until the
      // user clicks the confirmation link (see src/app/auth/callback/route.ts).
      const needsEmailConfirmation = !error && !data.session;
      return { error: error?.message || null, needsEmailConfirmation };
    },
    [supabase]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/me");
      if (!res.ok) throw new Error(`Request failed (${res.status}).`);
      const me: CurrentUser = await res.json();
      setUserState({
        id: me.id,
        name: me.name,
        email: me.email,
        role: me.role,
        initials: me.initials,
        avatarColor: me.avatar_color,
        orgRole: me.orgRole,
        isSuperAdmin: me.isSuperAdmin,
        viewingOrg: me.viewingOrg,
        company: me.company,
      });
    } catch (err) {
      console.error("[store] failed to refresh current user", err);
    }
  }, []);

  const requestPasswordReset = useCallback(
    async (email: string) => {
      // With the dashboard's reset template pointing at /auth/confirm the link works in any browser;
      // until then Supabase falls back to this redirect, which /auth/callback turns into the reset page.
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      return { error: error?.message || null };
    },
    [supabase]
  );

  const updatePassword = useCallback(
    async (password: string, opts?: { signOutOtherDevices?: boolean }) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { error: error.message };
      if (opts?.signOutOtherDevices) await supabase.auth.signOut({ scope: "others" }).catch(() => {});
      return { error: null };
    },
    [supabase]
  );

  const signOut = useCallback(
    async (opts?: { redirectTo?: string }) => {
      await supabase.auth.signOut().catch((err) => console.error("[auth] sign out failed", err));
      // The prototype-era fm.* keys (Ask AI history, drafts) belong to whoever was signed in; the
      // nav's collapsed state is a browser preference and stays. scenaric.activeProject.<userId>
      // is already per user, so it can stay too and reopens their project next time.
      try {
        Object.keys(window.localStorage)
          .filter((k) => k.startsWith("fm.") && k !== "fm.navCollapsed")
          .forEach((k) => window.localStorage.removeItem(k));
        window.sessionStorage.clear();
      } catch {
        // Storage can be unavailable (private mode); signing out still worked.
      }
      if (opts?.redirectTo) window.location.href = opts.redirectTo;
    },
    [supabase]
  );

  const [accountType, setAccountType] = usePersistentState("fm.accountType", "self");

  // Onboarding v3 keeps its state server-side (the project, its answers and story are saved as
  // the user goes — actions/onboarding-v3.ts), so there's no client-side onboarding blob here.

  // ---- Projects (real, Supabase) ----
  const [projects, setProjectsState] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  // Always holds the latest activeProjectId, readable from inside an in-flight async refresh
  // (refreshSignals/refreshEvents/refreshMatrixData/refreshScenarios below) to detect a project
  // switch that happened while that fetch was in flight — without this, a slow fetch for the
  // project the user just switched AWAY from can resolve after the new project's own fetch and
  // silently overwrite its state with the stale project's data.
  const activeProjectIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    activeProjectIdRef.current = activeProjectId;
  }, [activeProjectId]);

  // The open project is remembered per user in this browser, so a page refresh reopens it
  // instead of falling back to the first project. Plain read/write on purpose, not
  // usePersistentState: that one broadcasts to every open tab, which would swap the project
  // under someone working in another tab. Here each tab keeps its own until it reloads.
  const activeProjectStorageKey = user.id ? `scenaric.activeProject.${user.id}` : null;
  const rememberActiveProject = useCallback(
    (id: string | null) => {
      if (!activeProjectStorageKey) return;
      try {
        if (id) window.localStorage.setItem(activeProjectStorageKey, id);
        else window.localStorage.removeItem(activeProjectStorageKey);
      } catch {}
    },
    [activeProjectStorageKey]
  );
  const selectActiveProject = useCallback(
    (id: string | null) => {
      setActiveProjectId(id);
      rememberActiveProject(id);
    },
    [rememberActiveProject]
  );

  const [sampleProject, setSampleProject] = useState<SampleProject | null>(null);

  const refreshProjects = useCallback(async () => {
    const rows = await listProjects();
    const summaries = rows.map(toProjectSummary);
    setProjectsState(summaries);
    return summaries;
  }, []);

  useEffect(() => {
    if (!authed) {
      setProjectsState([]);
      setProjectsLoading(false);
      return;
    }
    setProjectsLoading(true);
    Promise.all([refreshProjects(), getSampleProject().catch(() => null)])
      .then(([summaries, sample]) => {
        setSampleProject(sample);
        let saved: string | null = null;
        try {
          saved = activeProjectStorageKey ? window.localStorage.getItem(activeProjectStorageKey) : null;
        } catch {}
        // A saved project that was deleted, or isn't in this org's list, falls back to the
        // first open project, and the fallback is remembered in its place.
        // The sample counts as a saved project too, so a refresh reopens it.
        const savedProject = saved ? (summaries.find((p) => p.id === saved) ?? (sample && sample.id === saved ? sample : undefined)) : undefined;
        const fallback = (summaries.find((p) => !p.archived) || summaries[0])?.id || null;
        // A project already chosen before the list arrived (onboarding resume) still wins.
        const next = activeProjectIdRef.current || savedProject?.id || fallback;
        setActiveProjectId(next);
        if (next !== saved) rememberActiveProject(next);
      })
      .catch((err) => console.error("[store] failed to load projects", err))
      .finally(() => setProjectsLoading(false));
  }, [authed, refreshProjects, activeProjectStorageKey, rememberActiveProject]);

  const renameProject = useCallback(
    async (id: string, name: string) => {
      await renameProjectAction(id, name);
      await refreshProjects();
    },
    [refreshProjects]
  );
  const duplicateProject = useCallback(
    async (id: string) => {
      await duplicateProjectAction(id);
      await refreshProjects();
    },
    [refreshProjects]
  );
  const archiveProject = useCallback(
    async (id: string) => {
      await setProjectArchived(id, true);
      await refreshProjects();
    },
    [refreshProjects]
  );
  const restoreProject = useCallback(
    async (id: string) => {
      await setProjectArchived(id, false);
      await refreshProjects();
    },
    [refreshProjects]
  );
  const deleteProject = useCallback(
    async (id: string) => {
      await deleteProjectAction(id);
      await refreshProjects();
    },
    [refreshProjects]
  );

  // `project` (legacy singular) derives from the active project row so every existing
  // methodology page keeps reading the same shape it always has.
  const isSampleProject = !!sampleProject && activeProjectId === sampleProject.id;
  const project: Project = useMemo(() => {
    const active = projects.find((p) => p.id === activeProjectId);
    if (!active && sampleProject && activeProjectId === sampleProject.id) {
      return {
        name: sampleProject.name,
        role: "Viewer",
        focal_question: sampleProject.focal_question,
        horizon: sampleProject.horizon,
        industry: sampleProject.industry ?? "",
        summary: "",
        created: "",
      };
    }
    // No project open (e.g. a new user before onboarding): show nothing rather than the demo
    // sample content, which would look like a real project of theirs.
    if (!active) return NO_PROJECT;
    return {
      name: active.name,
      role: "Owner",
      focal_question: active.focal_question,
      horizon: active.horizon,
      industry: active.industry,
      summary: active.summary || "",
      created: active.created || active.lastEdited,
    };
  }, [projects, activeProjectId, sampleProject]);
  // The real state transition happens via setActiveProjectId; kept only so existing
  // call sites (page-projects.tsx's openProject) that pass a full Project object don't
  // need to change — `project` above already re-derives from activeProjectId.
  const setProject = useCallback((_v: Project) => {
    void _v;
  }, []);

  // ---- Which steps are open (beta feedback 2027-01-01; rules in step-access.ts) ----
  // Declared before Signals and the Matrix so their refreshes can re-check it: adding a second
  // signal with both ends, or choosing the axes, opens the next step without a page change.
  const [stepAccess, setStepAccess] = useState<StepAccess | null>(null);
  const refreshStepAccess = useCallback(async (projectId?: string) => {
    const id = projectId ?? activeProjectIdRef.current;
    if (!id) return;
    try {
      const access = await getStepAccess(id);
      if (activeProjectIdRef.current !== id) return;
      setStepAccess(access);
    } catch (err) {
      // Unknown means open: a failed check must never lock anyone out.
      console.error("[store] couldn't check which steps are open", err);
    }
  }, []);
  useEffect(() => {
    setStepAccess(null);
    if (activeProjectId) void refreshStepAccess(activeProjectId);
  }, [activeProjectId, refreshStepAccess]);

  // ---- Matrix (real, Supabase) — Matrix backend build, Step 4 (§7) ----
  // Declared before Signals below so createSignal/updateSignal can call refreshMatrixData
  // (which classifies buckets) right after their scoring completes, mirroring the on-demand
  // scoreSignal path further down — the Matrix page should never show a scored, dot-positioned
  // signal that's still bucket-null just because the user never revisited it.
  const [matrixDots, setMatrixDots] = useState<MatrixDot[]>([]);
  const [matrixDotsLoading, setMatrixDotsLoading] = useState(true);
  const [pendingScoringCount, setPendingScoringCount] = useState(0);
  const [pendingScoringIds, setPendingScoringIds] = useState<string[]>([]);

  const refreshMatrixData = useCallback(async (projectId: string) => {
    // The retired star-rating classification (classifyMatrixBuckets: one AI call per unrated
    // force, run on every load and after every force edit) is no longer called: nothing reads
    // matrix_dots.bucket since Matrix v4 (2026-12-26), and awaiting it after a build is what
    // left "Change axes" stuck on "building" for minutes. This is now a plain read.
    const result = await getMatrixData(projectId);
    if (activeProjectIdRef.current !== projectId) return; // project switched while this was in flight — don't clobber the new one's state
    setMatrixDots(result.dots.map(toMatrixDot));
    setPendingScoringCount(result.pendingScoringCount);
    setPendingScoringIds(result.pendingScoringIds);
    void refreshStepAccess(projectId);
  }, [refreshStepAccess]);

  useEffect(() => {
    // Clear first, on every switch: never show the previous project's data while this one loads.
    setMatrixDots([]);
    setPendingScoringCount(0);
    setPendingScoringIds([]);
    if (!activeProjectId) {
      setMatrixDotsLoading(false);
      return;
    }
    setMatrixDotsLoading(true);
    refreshMatrixData(activeProjectId)
      .catch((err) => console.error("[store] failed to load matrix data", err))
      .finally(() => setMatrixDotsLoading(false));
  }, [activeProjectId, refreshMatrixData]);

  // ---- Matrix v2 (real, Supabase) — two-question placement, alongside matrixDots above ----
  const [matrixPlacements, setMatrixPlacements] = useState<MatrixPlacementRow[]>([]);
  const [matrixPlacementsLoading, setMatrixPlacementsLoading] = useState(true);
  const [scenarioAxisIds, setScenarioAxisIdsState] = useState<string[]>([]);
  const [axisHeadlines, setAxisHeadlinesState] = useState<Record<string, string>>({});
  const [strategicChoices, setStrategicChoicesState] = useState<StrategicChoice[]>([]);
  const [forceChecks, setForceChecksState] = useState<Record<string, ForceCheck>>({});

  useEffect(() => {
    // Clear first, on every switch: never show the previous project's data while this one loads.
    setMatrixPlacements([]);
    setScenarioAxisIdsState([]);
    setAxisHeadlinesState({});
    setStrategicChoicesState([]);
    setForceChecksState({});
    if (!activeProjectId) {
      setMatrixPlacementsLoading(false);
      return;
    }
    let cancelled = false;
    setMatrixPlacementsLoading(true);
    getMatrixV2Data(activeProjectId)
      .then((result) => {
        if (cancelled) return;
        setMatrixPlacements(result.placements);
        setScenarioAxisIdsState(result.axisIds);
        setAxisHeadlinesState(result.headlines);
        setStrategicChoicesState(result.choices);
        setForceChecksState(Object.fromEntries(result.forceChecks.map((c) => [c.signalId, c])));
      })
      .catch((err) => console.error("[store] failed to load matrix v2 data", err))
      .finally(() => {
        if (!cancelled) setMatrixPlacementsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  // Latest drag per force: a slow reply to an earlier drag must not snap the circle back over a
  // newer one.
  const dragSeq = React.useRef<Record<string, number>>({});
  const setMatrixPlacementDrag = useCallback(async (projectId: string, signalId: string, x: number, y: number, plausible: Plausible | null) => {
    const seq = (dragSeq.current[signalId] ?? 0) + 1;
    dragSeq.current[signalId] = seq;
    const upsert = (row: MatrixPlacementRow) => (prev: MatrixPlacementRow[]) =>
      prev.some((p) => p.signalId === signalId) ? prev.map((p) => (p.signalId === signalId ? row : p)) : [...prev, row];

    let before: MatrixPlacementRow | undefined;
    setMatrixPlacements((prev) => {
      before = prev.find((p) => p.signalId === signalId);
      const next = dragPlacement(x, y, plausible);
      return upsert({ signalId, choiceIds: before?.choiceIds ?? null, ...next, confirmed: true, bet: null, placedBy: "drag" })(prev);
    });
    try {
      const row = await placeForceDrag(projectId, signalId, x, y, plausible);
      if (dragSeq.current[signalId] === seq) setMatrixPlacements(upsert(row));
    } catch (err) {
      if (dragSeq.current[signalId] === seq) {
        setMatrixPlacements((prev) => (before ? upsert(before)(prev) : prev.filter((p) => p.signalId !== signalId)));
      }
      throw err;
    }
  }, []);

  const setStrategicChoices = useCallback(async (projectId: string, choices: { id?: string; title: string; detail?: string | null }[]) => {
    // The optimistic rows carry whatever id the caller invented for a brand-new choice (MXAssess
    // ticks it immediately), so they're marked unarchived and replaced wholesale by the server's
    // real rows on return.
    const optimistic: StrategicChoice[] = choices.map((c, i) => ({
      id: c.id ?? `pending-${i}`,
      title: c.title,
      detail: c.detail ?? null,
      position: i,
      source: "user",
      archived: false,
    }));
    const previous = strategicChoices;
    setStrategicChoicesState(optimistic);
    try {
      setStrategicChoicesState(await setStrategicChoicesAction(projectId, choices));
    } catch (err) {
      setStrategicChoicesState(previous);
      throw err;
    }
  }, [strategicChoices]);

  // Updates the one force's entry from the action's own return value rather than refetching the
  // project — the same "the call already returned the row that changed" shape as
  // setMatrixPlacementDrag. A null return means no verdict was formed (the force's poles
  // aren't named yet, so the inline pole editor owns that case): drop any stale entry.
  const qualifyForce = useCallback(async (projectId: string, signalId: string) => {
    const check = await qualifyForceAction(projectId, signalId);
    setForceChecksState((prev) => {
      if (check) return { ...prev, [signalId]: check };
      if (!(signalId in prev)) return prev;
      const next = { ...prev };
      delete next[signalId];
      return next;
    });
  }, []);

  const dismissForceCheck = useCallback(async (projectId: string, signalId: string) => {
    const check = await dismissForceCheckAction(projectId, signalId);
    if (check) setForceChecksState((prev) => ({ ...prev, [signalId]: check }));
  }, []);

  const refreshStrategicChoices = useCallback(async (projectId: string) => {
    setStrategicChoicesState(await listStrategicChoices(projectId, { includeArchived: true }));
  }, []);

  const setMatrixAxes = useCallback(async (projectId: string, ids: string[]) => {
    const newIds = await setScenarioAxes(projectId, ids); // throws Error(AXES_LOCKED) — callers catch it
    setScenarioAxisIdsState(newIds);
  }, []);

  const setMatrixHeadline = useCallback(async (projectId: string, signalId: string, side: "a" | "b", eventId: string) => {
    await setAxisHeadlineAction(projectId, signalId, side, eventId);
    setAxisHeadlinesState((h) => ({ ...h, [`${signalId}:${side}`]: eventId }));
  }, []);

  // ---- Signals (real, Supabase) ----
  const [signals, setSignalsState] = useState<Signal[]>([]);
  const [signalsLoading, setSignalsLoading] = useState(true);

  const refreshSignals = useCallback(async (projectId: string) => {
    const rows = await listSignals(projectId);
    if (activeProjectIdRef.current !== projectId) return; // see activeProjectIdRef's comment above
    setSignalsState(rows.map(toSignal));
    void refreshStepAccess(projectId);
  }, [refreshStepAccess]);

  useEffect(() => {
    // Clear first, on every switch: never show the previous project's data while this one loads.
    setSignalsState([]);
    if (!activeProjectId) {
      setSignalsLoading(false);
      return;
    }
    setSignalsLoading(true);
    refreshSignals(activeProjectId)
      .catch((err) => console.error("[store] failed to load signals", err))
      .finally(() => setSignalsLoading(false));
  }, [activeProjectId, refreshSignals]);

  const createSignal = useCallback(
    async (input: {
      projectId: string;
      category: SteepCategory;
      source: string;
      title: string;
      question?: string | null;
      body?: string;
      poleA: string;
      poleB: string;
      impact?: number | null;
      uncertainty?: "Low" | "Medium" | "High" | null;
      origin?: SignalOrigin;
      groundedInsightIds?: string[];
    }) => {
      const row = await createSignalAction(input);
      await refreshSignals(input.projectId);
      // Fire-and-forget: don't block signal creation on scoring latency (mirrors how
      // "Suggest signals" already chains suggest -> score non-blocking). Refreshes signals
      // and matrix data once scoring lands, so the card updates off "Not yet scored" and the
      // new dot gets classified without waiting for the user to revisit the Matrix page.
      scoreOneSignal(input.projectId, row.id)
        .then(() => Promise.all([refreshSignals(input.projectId), refreshMatrixData(input.projectId)]))
        .catch((err) => console.error("[store] auto-score failed for new signal", err));
      return toSignal(row);
    },
    [refreshSignals, refreshMatrixData]
  );

  const updateSignal = useCallback(
    async (input: {
      id: string;
      title?: string;
      body?: string;
      category?: SteepCategory;
      source?: string;
      poleA?: string;
      poleB?: string;
      impact?: number | null;
      uncertainty?: "Low" | "Medium" | "High" | null;
    }) => {
      if (!activeProjectId) throw new Error("No active project.");
      const row = await updateSignalAction({ ...input, projectId: activeProjectId });
      await refreshSignals(activeProjectId);
      // Self-heals a signal left unscored (e.g. a swallowed AIGenerationFailedError at
      // creation time) — mirrors createSignal's fire-and-forget scoring above, including the
      // matrix-data refresh so the dot gets classified as soon as scoring lands.
      if (activeProjectId && (row.impact == null || row.uncertainty == null)) {
        scoreOneSignal(activeProjectId, row.id)
          .then(() => Promise.all([refreshSignals(activeProjectId), refreshMatrixData(activeProjectId)]))
          .catch((err) => console.error("[store] auto-score failed for edited signal", err));
      }
      return toSignal(row);
    },
    [activeProjectId, refreshSignals, refreshMatrixData]
  );

  const deleteSignal = useCallback(
    async (id: string) => {
      if (!activeProjectId) return;
      await deleteSignalAction(activeProjectId, id);
      await refreshSignals(activeProjectId);
    },
    [activeProjectId, refreshSignals]
  );

  // ---- Events (real, Supabase) — Signals page "Events" view ----
  const [events, setEventsState] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  const refreshEvents = useCallback(async (projectId: string) => {
    const [rows, indicators] = await Promise.all([listEventsWithLinks(projectId), listIndicatorsForProject(projectId)]);
    const indicatorIdByEvent = new Map<string, string>();
    for (const indicator of indicators) {
      if (indicator.event_id) indicatorIdByEvent.set(indicator.event_id, indicator.id);
    }
    if (activeProjectIdRef.current !== projectId) return; // see activeProjectIdRef's comment above
    setEventsState(rows.map((row) => toEventItem(row, indicatorIdByEvent.get(row.id) ?? null)));
  }, []);

  useEffect(() => {
    // Clear first, on every switch: never show the previous project's data while this one loads.
    setEventsState([]);
    if (!activeProjectId) {
      setEventsLoading(false);
      return;
    }
    setEventsLoading(true);
    refreshEvents(activeProjectId)
      .catch((err) => console.error("[store] failed to load events", err))
      .finally(() => setEventsLoading(false));
  }, [activeProjectId, refreshEvents]);

  // Same fm:*-updated convention as fm:signals-updated — Ask AI/news-match writes that touch
  // events elsewhere (not through this store) dispatch this so the Signals page picks them up
  // without a reload. See ai-news-items.ts's news-match-to-event promotion.
  useEffect(() => {
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.projectId && detail.projectId === activeProjectId) refreshEvents(detail.projectId);
    };
    window.addEventListener("fm:events-updated", onUpdated);
    return () => window.removeEventListener("fm:events-updated", onUpdated);
  }, [activeProjectId, refreshEvents]);

  // The current Matrix's data in one call — used by the realtime listener below and directly after
  // a futures build (new axes), so the page doesn't depend on realtime being connected.
  const reloadMatrixV2 = useCallback(async (projectId: string) => {
    const result = await getMatrixV2Data(projectId);
    if (activeProjectIdRef.current !== projectId) return;
    setMatrixPlacements(result.placements);
    setScenarioAxisIdsState(result.axisIds);
    setAxisHeadlinesState(result.headlines);
    setStrategicChoicesState(result.choices);
    setForceChecksState(Object.fromEntries(result.forceChecks.map((c) => [c.signalId, c])));
  }, []);

  // Matrix v2 realtime (design/handoff/2026-10-01/CLAUDE_CODE_MATRIX_V2_PROMPTS.md, Prompt 5) —
  // the FIRST use of Supabase Realtime anywhere in this codebase. Every other "live update" here
  // (fm:events-updated above, fm:signals-updated, fm:persist) is a same-tab window.dispatchEvent
  // after a local mutation — it never crosses tabs or sessions. Prompt 6's own verify step 9
  // ("adding an event on the Signals Library in tab 1 updates the Matrix event cards in tab 2")
  // genuinely needs cross-client delivery, which only Postgres-level realtime provides — hence
  // this, plus 0041_matrix_v2_realtime.sql adding these 5 tables to the supabase_realtime
  // publication (a table emits no change events to any client until it's added there).
  // On any change, refetch the affected slice wholesale rather than patching the payload in by
  // hand — matches this store's existing refresh-on-signal convention and stays correct
  // regardless of which columns a given change touched.
  useEffect(() => {
    if (!activeProjectId) return;
    const projectId = activeProjectId;
    const filter = `project_id=eq.${projectId}`;

    const refreshMatrixV2 = () => reloadMatrixV2(projectId).catch((err) => console.error("[store] realtime refresh (matrix v2) failed", err));

    const channel = supabase
      .channel(`matrix-v2:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "matrix_placements", filter }, refreshMatrixV2)
      .on("postgres_changes", { event: "*", schema: "public", table: "axes", filter }, refreshMatrixV2)
      .on("postgres_changes", { event: "*", schema: "public", table: "axis_headlines", filter }, refreshMatrixV2)
      .on("postgres_changes", { event: "*", schema: "public", table: "strategic_choices", filter }, refreshMatrixV2)
      .on("postgres_changes", { event: "*", schema: "public", table: "force_checks", filter }, refreshMatrixV2)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter }, () => {
        refreshEvents(projectId).catch((err) => console.error("[store] realtime refresh (events) failed", err));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "event_signal_links", filter }, () => {
        refreshEvents(projectId).catch((err) => console.error("[store] realtime refresh (event_signal_links) failed", err));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeProjectId, supabase, refreshEvents, reloadMatrixV2]);

  const createEvent = useCallback(
    async (input: {
      projectId: string;
      title: string;
      description?: string;
      category?: SteepCategory | null;
      status: "observed" | "possible";
      isWildcard?: boolean;
      occurredOn?: string | null;
      windowLabel?: string | null;
      impact?: number | null;
      likelihood?: "Low" | "Medium" | "High" | null;
      precursor?: string | null;
      source?: string | null;
      createdVia?: "manual" | "news_match" | "ai" | "insight";
      insightId?: string | null;
      links: EventLink[];
    }) => {
      const row = await createEventAction(input);
      await refreshEvents(input.projectId);
      return toEventItem(row, null);
    },
    [refreshEvents]
  );

  const updateEvent = useCallback(
    async (input: {
      id: string;
      title?: string;
      description?: string;
      category?: SteepCategory | null;
      status?: "observed" | "possible";
      isWildcard?: boolean;
      occurredOn?: string | null;
      windowLabel?: string | null;
      impact?: number | null;
      likelihood?: "Low" | "Medium" | "High" | null;
      precursor?: string | null;
      source?: string | null;
    }) => {
      if (!activeProjectId) throw new Error("No active project.");
      const row = await updateEventAction({ ...input, projectId: activeProjectId });
      await refreshEvents(activeProjectId);
      return row;
    },
    [activeProjectId, refreshEvents]
  );

  // Signals Library v2 — the event drawer's "attach"/"switch side"/"unlink" actions, and the
  // Inbox's "Group into forces" confirm flow (ai-forces.ts calls the raw action directly for
  // its own server-side linking; this wrapper is for client-initiated links that need the
  // store's cached `events` to refresh afterward).
  const linkEvent = useCallback(
    async (eventId: string, signalId: string, side: "a" | "b") => {
      if (!activeProjectId) return;
      await linkEventAction({ projectId: activeProjectId, eventId, signalId, side });
      await refreshEvents(activeProjectId);
    },
    [activeProjectId, refreshEvents]
  );

  const unlinkEvent = useCallback(
    async (eventId: string, signalId: string) => {
      if (!activeProjectId) return;
      await unlinkEventAction(activeProjectId, eventId, signalId);
      await refreshEvents(activeProjectId);
    },
    [activeProjectId, refreshEvents]
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      if (!activeProjectId) return;
      await deleteEventAction(activeProjectId, id);
      await refreshEvents(activeProjectId);
    },
    [activeProjectId, refreshEvents]
  );

  // On-demand single-signal scoring — Signals Library's "Add to Matrix" on an unscored
  // signal. Unlike createSignal/updateSignal's fire-and-forget scoring, this awaits and lets
  // AIGenerationFailedError propagate: the caller navigates to the Matrix only on success, so
  // it needs to know whether scoring actually landed. Also refreshes matrixDots (not just
  // signals) — matrixDots only auto-refreshes on activeProjectId changes, not on route
  // navigation, so without this a signal scored here wouldn't have a dot yet by the time the
  // Matrix page reads store.matrixDots if that state had already been loaded earlier.
  const scoreSignal = useCallback(
    async (projectId: string, signalId: string) => {
      await scoreOneSignal(projectId, signalId);
      await Promise.all([refreshSignals(projectId), refreshMatrixData(projectId)]);
    },
    [refreshSignals, refreshMatrixData]
  );

  const updateMatrixDotPosition = useCallback(
    async (projectId: string, signalId: string, x: number, y: number) => {
      await updateMatrixDotPositionAction(projectId, signalId, x, y);
      // The position update already cleared the now-stale bucket to null (matrix.ts can't
      // determine Wildcard membership itself — that's a content judgment). Reclassify this
      // one signal immediately rather than waiting for the next full-page classify sweep, so
      // the dot doesn't sit bucket-less after a drag the user just watched happen.
      // Best-effort: on failure it's left null, same honest "not yet classified" state as
      // any other unclassified signal, not a broken drag interaction.
      await reclassifySignal(projectId, signalId).catch((err) => console.error("[store] reclassify after drag failed", err));
      await refreshMatrixData(projectId);
    },
    [refreshMatrixData]
  );

  // ---- Scenarios (real, Supabase) — Canvas backend build, Step 5 (§8) ----
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState(true);

  const refreshScenarios = useCallback(async (projectId: string) => {
    const rows = await getScenarios(projectId);
    if (activeProjectIdRef.current !== projectId) return; // see activeProjectIdRef's comment above
    setScenarios(rows.map(toScenario));
    // Four futures open Storyline, Monitoring and Strategy.
    void refreshStepAccess(projectId);
  }, [refreshStepAccess]);

  useEffect(() => {
    // Clear first, on every switch: never show the previous project's data while this one loads.
    setScenarios([]);
    if (!activeProjectId) {
      setScenariosLoading(false);
      return;
    }
    setScenariosLoading(true);
    refreshScenarios(activeProjectId)
      .catch((err) => console.error("[store] failed to load scenarios", err))
      .finally(() => setScenariosLoading(false));
  }, [activeProjectId, refreshScenarios]);

  // PATCH .../scenarios/:id restore/archive toggle — used by Canvas's "Past scenarios"
  // restore action. No AI call, just a persisted field flip + refetch.
  const archiveScenario = useCallback(
    async (scenarioId: string, archived: boolean) => {
      if (!activeProjectId) return;
      await setScenarioArchived(activeProjectId, scenarioId, archived);
      await refreshScenarios(activeProjectId);
    },
    [activeProjectId, refreshScenarios]
  );

  // ---- Everything below this line is still localStorage-simulated (later build-order steps) ----
  const [selectedDot, setSelectedDot] = useState("d2");
  const [storylineAskAiContext, setStorylineAskAiContext] = useState<{
    scenarioId: string;
    nodeIds: string[];
    nodeTitleById: Record<string, string>;
  } | null>(null);
  const [narrativeAskAiContext, setNarrativeAskAiContext] = useState<{ scenarioId: string; hasImplications: boolean } | null>(null);
  const [strategyAskAiContext, setStrategyAskAiContext] = useState<{
    selectedOption: { id: string; name: string } | null;
    selectedCell: { optionId: string; optionName: string; scenarioId: string; scenarioName: string } | null;
  } | null>(null);
  const [monitoringAskAiContext, setMonitoringAskAiContext] = useState<{ selectedEvent: { id: string; title: string } | null } | null>(null);
  const [matrixAskAiContext, setMatrixAskAiContext] = useState<{
    selectedDot: { signalId: string; title: string; quadrant: MxQuadrant | null } | null;
    topAxisPair: { signalId: string; title: string }[];
    axesLocked: boolean;
  } | null>(null);
  const [criticalUncertainties, setCriticalUncertainties] = usePersistentState<string[]>(
    "fm.cu",
    ["sg2", "sg4"] // AI Adoption, US-China decoupling
  );
  const [navCollapsed, setNavCollapsed] = usePersistentState("fm.navCollapsed", false);

  // buildScenarios ("Build Scenarios" confirm) is real, Supabase-backed (Step 5, §8) —
  // criticalUncertainties above stays a local-state container so the Re-axis flow (its real
  // commit/migration is out of scope for this build) needs zero changes. Refetches through
  // the canonical GET path (refreshScenarios) rather than hand-mapping the build response, so
  // the newly-built scenarios pick up their axisA/axisB snapshot the same way any other read
  // does.
  const buildScenarios = useCallback(
    async (input: {
      projectId: string;
      axisA: AxisInput;
      axisB: AxisInput;
      independenceState: "independent" | "correlated" | "uncertain";
      independenceRationale?: string[];
      requestedNames?: Partial<Record<Quadrant, string>>;
    }) => {
      await buildScenariosAction(input);
      setCriticalUncertainties([input.axisA.signalId, input.axisB.signalId]);
      // Only what a build changes: the futures, and the active axes. (Used to also await the
      // retired matrix_dots refresh, which could take minutes — see refreshMatrixData.)
      await Promise.all([refreshScenarios(input.projectId), reloadMatrixV2(input.projectId).catch((err) => console.error("[store] matrix reload after build failed", err))]);
    },
    [setCriticalUncertainties, refreshScenarios, reloadMatrixV2]
  );

  const store: Store = {
    authed,
    authLoading,
    signIn,
    signUp,
    signOut,
    refreshUser,
    requestPasswordReset,
    updatePassword,
    accountType,
    setAccountType,
    // On the sample, everyone is a viewer: every page's read-only mode switches on.
    user: isSampleProject ? { ...user, orgRole: "viewer" } : user,
    sampleProject,
    isSampleProject,
    refreshProjects: async () => {
      await refreshProjects();
    },
    project,
    setProject,
    projects,
    projectsLoading,
    renameProject,
    duplicateProject,
    archiveProject,
    restoreProject,
    deleteProject,
    activeProjectId,
    setActiveProjectId: selectActiveProject,
    signals,
    signalsLoading,
    refreshSignals,
    createSignal,
    updateSignal,
    deleteSignal,
    events,
    eventsLoading,
    refreshEvents,
    createEvent,
    updateEvent,
    deleteEvent,
    linkEvent,
    unlinkEvent,
    scoreSignal,
    matrixDots,
    setMatrixDots,
    matrixDotsLoading,
    pendingScoringCount,
    pendingScoringIds,
    refreshMatrixData,
    updateMatrixDotPosition,
    matrixPlacements,
    matrixPlacementsLoading,
    scenarioAxisIds,
    axisHeadlines,
    strategicChoices,
    forceChecks,
    stepAccess: isSampleProject ? null : stepAccess,
    refreshStepAccess,
    qualifyForce,
    dismissForceCheck,
    setMatrixPlacementDrag,
    setStrategicChoices,
    refreshStrategicChoices,
    setMatrixAxes,
    setMatrixHeadline,
    selectedDot,
    setSelectedDot,
    storylineAskAiContext,
    setStorylineAskAiContext,
    narrativeAskAiContext,
    setNarrativeAskAiContext,
    strategyAskAiContext,
    setStrategyAskAiContext,
    monitoringAskAiContext,
    setMonitoringAskAiContext,
    matrixAskAiContext,
    setMatrixAskAiContext,
    scenarios,
    scenariosLoading,
    setScenarios,
    refreshScenarios,
    reloadMatrix: reloadMatrixV2,
    archiveScenario,
    buildScenarios,
    criticalUncertainties,
    setCriticalUncertainties,
    navCollapsed,
    setNavCollapsed,
  };

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
