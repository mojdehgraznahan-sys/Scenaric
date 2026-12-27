// Examples shown in placeholders, matched to the project's industry (2026-12-27, beta feedback:
// "examples matched to the project's industry", "no demo data"). They used to be one sample energy
// story everywhere. Each industry has its own set; "Other" and an unset industry get a neutral
// one. No real company, person or region is named.
import type { Industry } from "@/lib/onboarding/config";

export type HintId = "awake" | "decision" | "owner" | "uncert" | "o1" | "know" | "given" | "actors" | "good" | "bad";

export interface ExampleSet {
  projectName: string;
  force: { title: string; poleA: string; poleB: string };
  event: string;
  // Onboarding question hints, written as answers (shown after "e.g.").
  hints: Record<HintId, string>;
}

const OWNER = "the executive team, with board sign-off next quarter";

const NEUTRAL: ExampleSet = {
  projectName: "Growth strategy 2030",
  force: { title: "Pace of customer adoption of new channels", poleA: "Adoption stays gradual", poleB: "Adoption tips quickly" },
  event: "A major competitor exits two of your markets",
  hints: {
    awake: "committing to a growth plan the market won't support",
    decision: "where to invest for growth over the next few years",
    owner: OWNER,
    uncert: "how fast customers change how they buy; how regulation shifts",
    o1: "did our main market keep growing, or shrink?",
    know: "which customer groups will still be growing in five years",
    given: "costs keep rising; customers expect more online",
    actors: "key customers, a regulator, a large competitor",
    good: "we lead in our core market and doubled our new business",
    bad: "we invested early, demand stalled and we had to cut back",
  },
};

const BY_INDUSTRY: Record<Exclude<Industry, "Other">, ExampleSet> = {
  "Energy & Utilities": {
    projectName: "Grid storage strategy 2035",
    force: { title: "Speed of the shift to renewable generation", poleA: "Transition slows", poleB: "Transition accelerates" },
    event: "The regulator approves time-of-use pricing for households",
    hints: {
      awake: "building generation capacity that becomes a stranded asset",
      decision: "whether to invest in grid-scale storage now or wait",
      owner: OWNER,
      uncert: "how fast renewables grow; whether storage costs keep falling",
      o1: "did storage become cheaper than new peaking plants?",
      know: "how long today's power-purchase prices will hold",
      given: "electricity demand rises with electric vehicles and heat pumps",
      actors: "the energy regulator, grid operators, large industrial customers",
      good: "we run the largest storage fleet in our region at a profit",
      bad: "we built too early, prices fell and the plants never paid back",
    },
  },
  Technology: {
    projectName: "Platform strategy 2030",
    force: { title: "Enterprise adoption of AI tools", poleA: "Adoption stays cautious", poleB: "AI becomes standard" },
    event: "A new data-protection law limits where customer data can be stored",
    hints: {
      awake: "our core product being replaced by a cheaper AI-based tool",
      decision: "whether to rebuild the product around AI or extend what we have",
      owner: OWNER,
      uncert: "how fast enterprises adopt AI; how data rules tighten",
      o1: "did customers keep paying for software seats, or switch to usage pricing?",
      know: "which features customers will still pay a premium for",
      given: "cloud costs keep falling; buyers expect AI features",
      actors: "the large cloud providers, enterprise buyers, data regulators",
      good: "we became the default platform for our niche and grew recurring revenue",
      bad: "a cheaper AI tool took our mid-market customers and growth stalled",
    },
  },
  "Financial Services": {
    projectName: "Digital banking strategy 2030",
    force: { title: "Direction of interest rates", poleA: "Rates stay low", poleB: "Rates stay high" },
    event: "Regulators set new capital requirements for consumer lending",
    hints: {
      awake: "losing younger customers to digital-only competitors",
      decision: "whether to build our own digital offer or partner with a fintech",
      owner: OWNER,
      uncert: "where interest rates settle; how open-banking rules develop",
      o1: "did customers still keep their main account with a traditional bank?",
      know: "how much it costs to win a customer online compared with in branches",
      given: "payments keep moving to mobile; branch visits keep falling",
      actors: "the central bank, financial regulators, large fintechs",
      good: "we doubled our digital customers and cut our cost to serve",
      bad: "we lost deposits to new entrants and had to close branches in a hurry",
    },
  },
  "Healthcare & Life Sciences": {
    projectName: "Care delivery strategy 2032",
    force: { title: "Shift of care from hospitals to home", poleA: "Care stays hospital-based", poleB: "Care moves home" },
    event: "Public payers start reimbursing remote patient monitoring",
    hints: {
      awake: "our main treatment losing coverage from public payers",
      decision: "whether to invest in home and remote care services",
      owner: OWNER,
      uncert: "how payers reimburse new care models; how fast clinicians adopt them",
      o1: "were most follow-up visits done remotely by then?",
      know: "which treatments payers will keep covering at today's prices",
      given: "the population ages; chronic conditions become more common",
      actors: "public and private payers, the health regulator, clinician bodies",
      good: "we lead remote care in our specialty and outcomes improved",
      bad: "reimbursement stalled and our new services ran at a loss",
    },
  },
  "Consumer Goods & Retail": {
    projectName: "Channel strategy 2030",
    force: { title: "Share of sales made online", poleA: "Stores stay central", poleB: "Online dominates" },
    event: "A large marketplace raises its seller fees by a third",
    hints: {
      awake: "our stores losing traffic faster than online sales grow",
      decision: "how many stores to keep, and where to invest instead",
      owner: OWNER,
      uncert: "how shoppers split between stores and online; how far prices can rise",
      o1: "did people still visit stores for our category?",
      know: "what an online customer is worth compared with a store customer",
      given: "shoppers compare prices online; delivery expectations keep rising",
      actors: "large marketplaces, key suppliers, consumer regulators",
      good: "we grew online without losing our best stores",
      bad: "we kept too many stores and margins collapsed",
    },
  },
  "Manufacturing & Industrials": {
    projectName: "Supply chain strategy 2030",
    force: { title: "Stability of global supply chains", poleA: "Supply stays global", poleB: "Supply goes regional" },
    event: "Tariffs on a key imported component double",
    hints: {
      awake: "a key component becoming unavailable or far more expensive",
      decision: "whether to move part of production closer to our customers",
      owner: OWNER,
      uncert: "how trade rules change; how fast automation lowers labour costs",
      o1: "did we still source our key components from one region?",
      know: "the real cost of making our products closer to home",
      given: "energy costs stay volatile; customers want shorter lead times",
      actors: "key suppliers, trade authorities, our largest customers",
      good: "we run two regional supply chains and win on delivery time",
      bad: "we moved production early, demand fell and plants sat idle",
    },
  },
  "Transport & Logistics": {
    projectName: "Fleet strategy 2032",
    force: { title: "Speed of fleet electrification", poleA: "Diesel holds on", poleB: "Electric takes over" },
    event: "A city bans diesel delivery vans from its centre",
    hints: {
      awake: "buying a fleet that becomes too expensive to run or banned",
      decision: "when to switch our fleet to electric vehicles",
      owner: OWNER,
      uncert: "how fast charging networks grow; how cities restrict vehicles",
      o1: "were most of our routes run on electric vehicles by then?",
      know: "the full cost of an electric van over its life",
      given: "parcel volumes keep growing; drivers stay hard to hire",
      actors: "city authorities, vehicle makers, our largest shippers",
      good: "we run a low-cost electric fleet and win contracts on emissions",
      bad: "we switched too early, charging fell short and deliveries slipped",
    },
  },
  "Public Sector": {
    projectName: "Digital services plan 2030",
    force: { title: "Public trust in digital government services", poleA: "Trust erodes", poleB: "Trust grows" },
    event: "The national budget cuts operating funding for local services",
    hints: {
      awake: "not being able to deliver services as budgets shrink",
      decision: "which services to move online first",
      owner: "the leadership team, with approval from the elected council",
      uncert: "how budgets change; how many residents can use online services",
      o1: "did most residents use our services online by then?",
      know: "which services residents most want to use online",
      given: "the population ages; demand for social care rises",
      actors: "central government, elected officials, community groups",
      good: "most services are online and satisfaction went up",
      bad: "we moved online too fast and left vulnerable residents behind",
    },
  },
};

/** The example set for a project's industry; the neutral one for "Other" or no industry yet. */
export function examplesFor(industry: string | null | undefined): ExampleSet {
  return (industry && industry in BY_INDUSTRY ? BY_INDUSTRY[industry as keyof typeof BY_INDUSTRY] : null) ?? NEUTRAL;
}

/** "e.g. …" for a placeholder. */
export const eg = (text: string) => `e.g. ${text}`;
