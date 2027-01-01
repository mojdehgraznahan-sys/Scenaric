// Scenaric.ai data model — derived from the prototype data.js (window.FM_DATA)
import type { MatrixBucket } from "./matrix-mapping";

export type SteepCategory =
  | "Social"
  | "Technology"
  | "Economic"
  | "Ecological"
  | "Political";

export type Quadrant = "TL" | "TR" | "BL" | "BR";

export interface Project {
  name: string;
  role: string;
  focal_question: string;
  horizon: string;
  industry: string;
  summary: string;
  created: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  focal_question: string;
  horizon: string;
  industry: string;
  summary?: string;
  created?: string;
  stepsComplete: number;
  lastEdited: string;
  archived: boolean;
}

export interface Stats {
  sources: number;
  interviews: number;
  insights: number;
  voices: number;
  signals: number;
  scenarios: number;
  indicators: number;
}

export interface Source {
  id: string;
  name: string;
  type: "doc" | "audio" | "survey";
  status: "Complete" | "Processing";
  progress: number;
}

export interface Interview {
  id: string;
  initials: string;
  name: string;
  role: string;
  avatar_bg: string;
  avatar_fg: string;
  tag: SteepCategory;
  status: "Complete" | "Processing";
  quote: string;
}

export interface Signal {
  id: string;
  category: SteepCategory;
  source: string;
  title: string;
  // The signal as a plain question whose two answers are poleA and poleB ("Will customers pay
  // more for speed, or less?"), shown in place of the title when set (0080). Null until worded.
  question: string | null;
  // A force can go two ways over the horizon — poleA/poleB name the two ends of that
  // spectrum (e.g. "Tariffs soften" / "Tariffs bite harder"). Every event linked to this
  // signal pulls toward one side or the other (EventLink.side) — see pole.ts's slPole().
  poleA: string;
  poleB: string;
  // Nullable: a manually-added or freshly-AI-suggested signal can sit unscored
  // until it goes through impact/uncertainty scoring.
  impact: number | null;
  uncertainty: "Low" | "Medium" | "High" | null;
  body: string;
  createdAt: string;
}

// Signals Library — a specific occurrence (observed=past, possible=future), optionally
// flagged wildcard, linked to one or more signals ("forces") it pulls toward one pole
// (side) of. `side` is the only stored direction — the display label is always derived live
// from the linked signal's current poleA/poleB via pole.ts's slPole(), never frozen text.
export interface EventLink {
  signalId: string;
  side: "a" | "b";
}

export interface EventItem {
  id: string;
  // null falls back to the first linked signal's category at render time (eventCategory()).
  category: SteepCategory | null;
  body: string;
  status: "observed" | "possible";
  wildcard: boolean;
  // Formatted display date: occurred_on ("Mon YYYY") when observed, else window_label ("Q3 2027").
  date: string;
  title: string;
  impact: number | null;
  likelihood: "Low" | "Medium" | "High" | null;
  source: string | null;
  indicatorId: string | null;
  precursor: string | null;
  // The Knowledge Base insight this event was grounded in/derived from, if any — drives the
  // "✓ In Signals" done-state on the Knowledge Base page.
  insightId: string | null;
  // Where it came from. "chain" = an event in a future's chain, tracked on Monitoring for that
  // future (0070); Signals' inbox leaves those out.
  createdVia: "manual" | "news_match" | "ai" | "insight" | "chain";
  links: EventLink[];
}

export interface Scenario {
  id: string;
  name: string;
  quadrant: Quadrant;
  color: string;
  tagline: string;
  summary: string;
  narrative: string;
  archived?: boolean;
  reaxedAt?: number; // timestamp set when scenario axes were migrated (re-axis)
  // True once a human has hand-edited narrative/summary since they were last AI-generated —
  // "Expand with AI" must confirm before overwriting rather than silently clobbering it.
  narrativeEditedByUser?: boolean;
  logic?: string;
  plausible?: boolean;
  implausibilityNote?: string;
  // Axis A/B snapshot at creation time (from the axes row this scenario's axes_id points
  // to, which never changes after the fact even once a later re-axis deactivates it).
  axisA?: { signalId: string | null; label: string | null } | null;
  axisB?: { signalId: string | null; label: string | null } | null;
}

export interface MatrixDot {
  id: string;
  sigId: string;
  x: number; // 0..100 percent (0 = left)
  y: number; // 0..100 percent (0 = top)
  label: string;
  color: string;
  category: SteepCategory;
  selected?: boolean;
  // Schwartz zone — AI-classified and persisted server-side (ai-matrix.ts's
  // classifyMatrixBuckets), never recomputed client-side. Null until classification has run
  // for this signal (a real, valid intermediate state — see matrix.ts's MatrixDotData).
  bucket: MatrixBucket | null;
}

export interface Indicator {
  id: string;
  name: string;
  scenario: string;
  status: "Watch" | "Alert" | "On track";
  trend: string;
  note: string;
}

export interface Strategy {
  id: string;
  name: string;
  robustIn: string[];
  risk: "Low" | "Medium" | "High";
  cost: "Low" | "Medium" | "High";
  notes: string;
}

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  time: string;
  impact: "HIGH" | "MID";
}

export interface RecommendedAction {
  title: string;
  body: string;
}

export interface ChatMessage {
  role: "ai" | "user";
  text: string;
}

export interface ScenaricData {
  project: Project;
  projects: ProjectSummary[];
  stats: Stats;
  sources: Source[];
  interviews: Interview[];
  insights: string[];
  signals: Signal[];
  scenarios: Scenario[];
  axes: { x: string; y: string };
  quadrants: Record<Quadrant, string>;
  matrix_dots: MatrixDot[];
  indicators: Indicator[];
  strategies: Strategy[];
  news: NewsItem[];
  recommended: RecommendedAction[];
  chat_seed: ChatMessage[];
}
