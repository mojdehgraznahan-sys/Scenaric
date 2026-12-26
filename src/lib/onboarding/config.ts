// Onboarding v3 (design/handoff/2026-12-25/prototype/components/v3-onboarding.jsx) — the shared
// definitions onboarding and Settings › Project both use, ported verbatim: horizons, industries,
// the four question sets, the {h}/{end} filler, the three focal framings and the offline
// narrative template. Pure, client-safe, and covered by config.test.ts.
//
// Naming rule from the handoff: these are "question sets" / "steps" in code — never "chapter" —
// and nothing on screen mentions the method by name (SCHWARTZ_METHODOLOGY_SKILL.md stays behind
// the scenes).

export type Horizon = "1-2 years" | "3-5 years" | "5-10 years" | "10+ years";

/** [value, label, subtitle] — "5-10 years" is the preselected, recommended one. */
export const HORIZONS: readonly [Horizon, string, string][] = [
  ["1-2 years", "1–2 years", "Tactical"],
  ["3-5 years", "3–5 years", "A planning cycle"],
  ["5-10 years", "5–10 years", "The long view · recommended"],
  ["10+ years", "10+ years", "Transformational"],
];
export const DEFAULT_HORIZON: Horizon = "5-10 years";

export const INDUSTRIES = [
  "Energy & Utilities",
  "Technology",
  "Financial Services",
  "Healthcare & Life Sciences",
  "Consumer Goods & Retail",
  "Manufacturing & Industrials",
  "Transport & Logistics",
  "Public Sector",
  "Other",
] as const;
export type Industry = (typeof INDUSTRIES)[number];

export function isHorizon(v: unknown): v is Horizon {
  return typeof v === "string" && HORIZONS.some(([k]) => k === v);
}
export function isIndustry(v: unknown): v is Industry {
  return typeof v === "string" && (INDUSTRIES as readonly string[]).includes(v);
}

export function horizonLabel(h: string): string {
  return (HORIZONS.find(([k]) => k === h) ?? [h, h])[1];
}

/** [lo, hi] years ahead — the prototype's BC.horizonRange. "10+ years" reads as 10–15. */
export function horizonRange(h: string): [number, number] {
  const n = String(h || "").match(/\d+/g);
  if (!n) return [5, 10];
  const lo = +n[0];
  const hi = /\+/.test(h) ? lo + 5 : +n[n.length - 1];
  return [lo, Math.max(lo, hi)];
}

/** The prototype's v3Years: start year, last year, and the "2031–2036" span shown under the cards. */
export function horizonYears(h: string, now: Date = new Date()): { start: number; end: number; span: string } {
  const start = now.getFullYear();
  const [lo, hi] = horizonRange(h);
  return { start, end: start + hi, span: lo === hi ? String(start + hi) : `${start + lo}–${start + hi}` };
}

export interface FillContext {
  h: string;
  end: number | string;
}
export function fillContext(horizon: string, now?: Date): FillContext {
  return { h: horizonLabel(horizon), end: horizonYears(horizon, now).end };
}
/** {h} = the horizon label ("5–10 years"), {end} = the horizon's last year. */
export function fill(text: string, ctx: FillContext): string {
  return String(text).replace(/\{h\}/g, ctx.h).replace(/\{end\}/g, String(ctx.end));
}

// ─────────────────────── The four question sets ───────────────────────

export type AnswerKey = "awake" | "decision" | "owner" | "uncert" | "o1" | "know" | "given" | "actors" | "good" | "bad";
export const ANSWER_KEYS: readonly AnswerKey[] = ["awake", "decision", "owner", "uncert", "o1", "know", "given", "actors", "good", "bad"];
export type Answers = Partial<Record<AnswerKey, string>>;

export interface Question {
  id: AnswerKey;
  q: string;
  ph: string;
  big?: boolean;
  opt?: boolean;
}
export interface QuestionSet {
  id: "awake" | "unsure" | "motion" | "endings";
  title: string;
  intro: string;
  feeds: string;
  questions: Question[];
}

export const QUESTION_SETS: readonly QuestionSet[] = [
  {
    id: "awake",
    title: "What keeps you awake at night",
    // Handoff copy: "Your focal issue" — plain words, since the user hasn't met the term yet.
    feeds: "The question your planning will answer",
    intro: "Good plans start with what worries you most, so let's start there.",
    questions: [
      { id: "awake", q: "What keeps you awake at night about the business?", ph: "e.g. putting capital into the wrong market and not getting it back", big: true },
      { id: "decision", q: "Which decision does that worry keep coming back to?", ph: "e.g. whether and how to enter Southeast Asia", big: true },
      { id: "owner", q: "Who will make that call, and by when?", ph: "e.g. the executive team, board sign-off by Q2", opt: true },
    ],
  },
  {
    id: "unsure",
    title: "Looking out to {end}",
    // Handoff copy said "The uncertainties the AI ranks for your scenario axes". Changed twice:
    // the team ranks forces themselves (the AI suggests, never ranks), and a new user doesn't
    // know what a scenario or an axis is yet, so it says what the answers are for in plain words.
    feeds: "The big unknowns that could take your future in different directions",
    intro: "Now picture the next {h}. Some things you can see coming; others you can't.",
    questions: [
      { id: "uncert", q: "Over the next {h}, what are you most unsure about?", ph: "e.g. whether markets stay open; how fast customers adopt", big: true },
      { id: "o1", q: "If you could ask someone from {end} one question about how things turned out, what would you ask?", ph: "e.g. did the region stay open to foreign suppliers?", big: true },
      { id: "know", q: "What would you need to know today to make this decision with confidence?", ph: "e.g. which markets will let us own our operations", opt: true },
    ],
  },
  {
    id: "motion",
    title: "What's already in motion",
    // Handoff copy: "Predetermined elements and the people you depend on" — method jargon.
    feeds: "What's already settled, and the people you depend on",
    intro: "Not everything is open. Some things are already on their way, whatever else happens.",
    questions: [
      { id: "given", q: "What do you feel sure will happen over the next {h}, whatever else changes?", ph: "e.g. demand keeps rising; the population ages", big: true },
      { id: "actors", q: "Who could change your plans but isn't under your control?", ph: "e.g. key customers, a regulator, a supplier, a competitor", big: true, opt: true },
    ],
  },
  {
    id: "endings",
    title: "Two endings",
    // Handoff copy: "Your destination, and a check that the four futures cover both" — the user
    // doesn't know about the four futures yet.
    feeds: "Where you want to end up, and the outcome you most want to avoid",
    intro: "Last step. Imagine it's {end} and you're looking back at how it went.",
    questions: [
      { id: "good", q: "It went as well as it realistically could. What happened?", ph: "e.g. we're a top-3 supplier with local partners in two countries", big: true },
      { id: "bad", q: "It went badly. What happened?", ph: "e.g. we built plants early, rules tightened, we sold at a loss", big: true },
    ],
  },
];

/** A required answer needs 4+ characters; optional ones can be empty. */
export const MIN_ANSWER_LENGTH = 4;
export function isQuestionSetComplete(set: QuestionSet, answers: Answers): boolean {
  return set.questions.every((q) => q.opt || (answers[q.id] ?? "").trim().length >= MIN_ANSWER_LENGTH);
}
export const TOTAL_QUESTIONS = QUESTION_SETS.reduce((n, s) => n + s.questions.length, 0);
export function countAnswered(answers: Answers): number {
  return QUESTION_SETS.reduce((n, s) => n + s.questions.filter((q) => (answers[q.id] ?? "").trim()).length, 0);
}

/** Example data behind the DEMO flag ("Use the example project" / "Fill with example answers"). */
export const EXAMPLE_PROJECT = { name: "APAC Expansion 2030", company: "Helios Grid", industry: "Energy & Utilities" as Industry };
export const EXAMPLE_ANSWERS: Required<Answers> = {
  awake: "Putting serious capital into the wrong Southeast Asian market and not being able to get it back out",
  decision: "Whether and how to enter the Southeast Asian grid-storage market",
  owner: "The executive team, with board sign-off by Q2",
  uncert: "Whether SEA markets stay open to foreign suppliers; whether the US–China split forces the region to pick a side; how fast utilities buy storage",
  o1: "Did Southeast Asia stay open to foreign suppliers, or close behind local-content rules?",
  know: "Which markets will let us own our operations, and for how long",
  given: "Storage demand keeps rising with renewables, and the region's middle class keeps growing",
  actors: "National utilities, Indonesia's investment ministry, our Chinese inverter suppliers",
  good: "We're a top-3 storage supplier in the region, with local partners in Indonesia and Vietnam and a third of our revenue from SEA",
  bad: "We built plants early, ownership rules tightened, and we had to sell at a loss",
};

// ─────────────────────── Focal framings + narrative ───────────────────────

/** The prototype's v3Focals: three ways to frame the focal question from the user's own answers. */
export function focalFramings(answers: Answers, horizon: string): [string, string, string] {
  const h = horizonLabel(horizon);
  let who = ((answers.owner ?? "").split(/,|—|\bby\b|\bwith\b/i)[0] ?? "").trim() || "we";
  if (/^the /i.test(who)) who = "the " + who.slice(4);
  const dec = (answers.decision || "how to grow").trim().replace(/[.?]+$/, "");
  const d = dec.charAt(0).toLowerCase() + dec.slice(1);
  const tail = d.replace(/^(whether and how|whether or not|whether|how) to\s+/i, "");
  return [
    `How should ${who} decide ${d} over the next ${h}?`,
    `Over the next ${h}, what would have to be true for ${who} to ${tail}, and what should make it hold back?`,
    `How can ${who} ${tail} in a way that still works however the next ${h} turn out?`,
  ];
}

export const NARRATIVE_KEYS = ["situation", "worry", "uncertainties", "motion", "hope", "focal"] as const;
export type NarrativeKey = (typeof NARRATIVE_KEYS)[number];
export type Narrative = Record<NarrativeKey, string>;

export const NARRATIVE_LABELS: Record<NarrativeKey, string> = {
  situation: "WHERE YOU STAND",
  worry: "WHAT KEEPS YOU UP AT NIGHT",
  uncertainties: "WHAT YOU CAN'T YET KNOW · ONE PER LINE",
  motion: "WHAT'S ALREADY IN MOTION",
  hope: "THE ENDING YOU'RE AIMING FOR",
  focal: "YOUR FOCAL QUESTION",
};

/** Industry research (the one web step here) is limited per project per hour. */
export const RESEARCH_RUNS_PER_HOUR = 3;

export const MIN_FOCAL_LENGTH = 15;
export const MAX_FOCAL_LENGTH = 220;

const clean = (s: string | undefined | null) => String(s ?? "").trim().replace(/[.\s]+$/, "");
const lc = (s: string | undefined | null) => {
  const t = clean(s);
  return t.charAt(0).toLowerCase() + t.slice(1);
};

/**
 * The prototype's v3TemplateNarrative: a narrative written from the answers alone, used when the
 * model fails twice (project_narratives.source = 'template'). Deterministic.
 */
export function templateNarrative(input: {
  answers: Answers;
  company: string | null;
  industry: string | null;
  horizon: string;
  researchTexts?: string[];
  now?: Date;
}): Narrative {
  const a = input.answers;
  const h = horizonLabel(input.horizon);
  const { end } = horizonYears(input.horizon, input.now);
  const co = input.company || "Your company";
  const list = clean(a.uncert)
    .split(/;|\n|\. /)
    .map(clean)
    .filter(Boolean);
  const unc = [
    ...list.map((x) => x.charAt(0).toUpperCase() + x.slice(1)),
    a.o1 ? `The question you'd put to someone from ${end}: "${clean(a.o1).replace(/\?$/, "")}?"` : "",
    a.know ? `What you'd need to know today: ${lc(a.know)}.` : "",
  ].filter(Boolean);
  const rs = (input.researchTexts ?? []).slice(0, 2).join(" ");
  return {
    situation: `${co} works in ${(input.industry || "its industry").toLowerCase()} and is looking ${h} ahead. The decision on the table: ${lc(a.decision)}.${a.owner ? " The call sits with " + lc(a.owner) + "." : ""}${rs ? " Early research: " + rs : ""}`,
    worry: `What keeps the team up at night is ${lc(a.awake)}.${a.bad ? " The ending everyone wants to avoid: " + lc(a.bad) + "." : ""}`,
    uncertainties: unc.join("\n"),
    motion: `${a.given ? clean(a.given) + "." : ""}${a.actors ? " Outside your control: " + lc(a.actors) + "." : ""}`.trim(),
    hope: a.good ? `By ${end}, ${lc(a.good)}.` : "",
    focal: focalFramings(a, input.horizon)[0],
  };
}

/**
 * Null when a model-written narrative is usable; otherwise why not (generateNarrative then retries
 * once, and falls back to templateNarrative). `hope` may be empty when there's no good ending.
 */
export function narrativeProblem(n: Partial<Record<string, unknown>>): string | null {
  for (const k of NARRATIVE_KEYS) {
    if (typeof n[k] !== "string") return `"${k}" is missing.`;
    if (k !== "hope" && !(n[k] as string).trim()) return `"${k}" is empty.`;
  }
  const focal = (n.focal as string).trim();
  if (focal.length < MIN_FOCAL_LENGTH || focal.length > MAX_FOCAL_LENGTH) return `The focal question must be ${MIN_FOCAL_LENGTH}–${MAX_FOCAL_LENGTH} characters.`;
  if (!/^(how|what)\b/i.test(focal)) return "The focal question must start with How or What.";
  const lines = (n.uncertainties as string).split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 1) return "There must be at least one uncertainty.";
  return null;
}
