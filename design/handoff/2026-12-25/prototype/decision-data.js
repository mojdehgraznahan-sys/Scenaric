// Monitoring + Strategy decision layer: tracked event likelihoods, scenario links,
// discovered events, action cards, target-scenario routes and briefings.
// Likelihood lives on EVENTS only. Scenarios get momentum (relative evidence), never probability.
window.FM_DECISIONS = {
  lastScan: "Today 06:00",
  sourcesScanned: 214,
  window: ["Jul 12", "Jul 26", "Aug 9", "Aug 23", "Sep 6", "Sep 20", "Oct 4"],
  levels: ["Ruled out", "Low", "Medium", "High", "Occurred"],
  phases: ["Precursors", "Catalysts", "First-order", "Second-order", "Realised"],
  // hist: one likelihood level per window point (0 Ruled out … 4 Occurred)
  tracked: [
    { evId: "ev5", title: "ASEAN customs harmonisation clears final ratification", force: "ASEAN trade harmonisation", pole: "Openness", impact: 4, phase: 1, lever: "influence", supports: ["sc1", "sc2"],
      hist: [2, 2, 2, 2, 2, 1, 1], change: { date: "Sep 18", source: "Inquirer", cite: "Philippine Senate defers vote on the ASEAN customs protocol to the 2027 session." } },
    { evId: "evi5", title: "Singapore and Indonesia sign a cross-border data-flow pact", force: "ASEAN trade harmonisation", pole: "Openness", impact: 4, phase: 1, lever: "influence", supports: ["sc1", "sc2"],
      hist: [1, 1, 1, 1, 2, 2, 2], change: { date: "Sep 4", source: "Straits Times", cite: "Trade ministers publish a joint negotiating text; signing targeted for H1 2028." } },
    { evId: "ev6", title: "Enterprise AI capex in SEA passes $20B", force: "Gen AI enterprise adoption", pole: "Adoption accelerates", impact: 3, phase: 2, lever: "influence", supports: ["sc1", "sc2"],
      hist: [2, 2, 2, 3, 3, 3, 3], change: { date: "Aug 20", source: "IDC", cite: "Q2 regional AI spend tracker revised up 34%; run-rate now $17.8B." } },
    { evId: "ev8", title: "US–China tariff climbdown", force: "US-China decoupling", pole: "Decoupling reverses", impact: 5, phase: 1, lever: "watch", supports: ["sc1", "sc3"],
      hist: [1, 1, 1, 1, 1, 1, 1], change: null },
    { evId: "ev1", title: "Indonesia raises e-commerce foreign-ownership cap to 67%", force: "ASEAN trade harmonisation", pole: "Openness", impact: 3, phase: 0, lever: "watch", supports: ["sc1", "sc2"],
      hist: [4, 4, 4, 4, 4, 4, 4], change: null },
    { evId: "ev7", title: "Indonesia mandates in-country data residency", force: "ASEAN trade harmonisation", pole: "Fragmentation", impact: 4, phase: 1, lever: "watch", supports: ["sc2", "sc3", "sc4"],
      hist: [3, 3, 3, 3, 3, 3, 3], change: null },
    { evId: "evi4", title: "Vietnam requires local hosting for platforms above 1M users", force: "ASEAN trade harmonisation", pole: "Fragmentation", impact: 4, phase: 1, lever: "watch", supports: ["sc3", "sc4"],
      hist: [2, 2, 2, 2, 3, 3, 3], change: { date: "Sep 2", source: "VnExpress", cite: "Ministry of Information publishes Decree 53 amendments for public consultation." } },
    { evId: "evi2", title: "Malaysia caps foreign ownership of data centres at 49%", force: "ASEAN trade harmonisation", pole: "Fragmentation", impact: 4, phase: 1, lever: "influence", supports: ["sc3", "sc4"],
      hist: [2, 2, 2, 2, 2, 1, 1], change: { date: "Sep 24", source: "The Edge", cite: "MITI withdraws the draft after hyperscaler and chamber submissions." } },
    { evId: "evo1", title: "Engineering attrition in Ho Chi Minh City falls below 15%", force: "Competition for young tech talent", pole: "Pressure eases", impact: 3, phase: 2, lever: "shape", supports: ["sc1", "sc2", "sc3", "sc4"],
      hist: [1, 1, 1, 1, 1, 1, 1], change: null },
    { evId: "ev4", title: "US adds 14 SEA-based firms to the Entity List", force: "US-China decoupling", pole: "Decoupling deepens", impact: 4, phase: 1, lever: "watch", supports: ["sc2", "sc4"],
      hist: [3, 4, 4, 4, 4, 4, 4], change: { date: "Jul 22", source: "FT", cite: "Commerce Department adds SEA subsidiaries to export-control list." } },
  ],
  signposts: [
    { id: "sp1", scenario: "sc1", name: "Single ASEAN customs window goes live", state: "not yet" },
    { id: "sp2", scenario: "sc1", name: "SG–ID data-flow pact signed", state: "approaching" },
    { id: "sp3", scenario: "sc2", name: "A third sovereign AI stack launches in ASEAN", state: "hit", hitAt: 3 },
    { id: "sp4", scenario: "sc2", name: "Two or more ASEAN-6 diverge on content-moderation law", state: "approaching" },
    { id: "sp5", scenario: "sc3", name: "Vietnam local-hosting decree enacted", state: "approaching" },
    { id: "sp6", scenario: "sc3", name: "US–China tariff rollback announced", state: "not yet" },
    { id: "sp7", scenario: "sc4", name: "Entity List extended to SEA subsidiaries", state: "hit", hitAt: 1 },
    { id: "sp8", scenario: "sc4", name: "Capital controls in any ASEAN-6 market", state: "not yet" },
  ],
  // New developments found by the daily scan, not yet in the project.
  inbox: [
    { id: "nx1", title: "Thailand and Singapore launch a joint sandbox for cross-border AI models", source: "Nikkei Asia", time: "3h", fits: true, force: "Gen AI enterprise adoption", pole: "Adoption accelerates", supports: ["sc1", "sc2"], likelihood: "Observed" },
    { id: "nx2", title: "Gulf sovereign funds commit $12B to SEA data centres on local-ownership terms", source: "Bloomberg", time: "9h", fits: false, proposal: "New force: Sovereign compute capital", supports: [], likelihood: "Observed" },
    { id: "nx3", title: "Vietnam drafts a national-LLM requirement for public-sector procurement", source: "Reuters", time: "1d", fits: false, proposal: "New force: Sovereign compute capital", supports: [], likelihood: "Medium" },
    { id: "nx4", title: "Indonesia's OJK proposes onshore cloud for all payment processors", source: "Jakarta Post", time: "2d", fits: true, force: "ASEAN trade harmonisation", pole: "Fragmentation", supports: ["sc3", "sc4"], likelihood: "Medium" },
  ],
  // Action cards emitted by Monitoring when a threshold is crossed.
  actions: [
    { id: "a1", raised: "1d", urgency: "Urgent", audience: "CEO", scenario: "sc1", trigger: "Target catalyst weakening", evidence: "ev5",
      title: "Pause the Singapore single-HQ consolidation",
      body: "Customs ratification dropped from Medium to Low. The HQ move only pays off once a single customs window exists. Hold Phase 2 and keep capital in the federated build-out.",
      effect: { move: "m5", status: "paused" } },
    { id: "a2", raised: "3d", urgency: "High", audience: "CEO", scenario: "sc3", trigger: "Blocker rising", evidence: "evi4",
      title: "Arm the Vietnam hosting hedge",
      body: "Vietnam's local-hosting rule moved to High. Pre-qualify an in-country hosting partner now so the switch takes weeks, not quarters. Est. $2.4M.",
      effect: { move: "h1", status: "armed" } },
    { id: "a3", raised: "5d", urgency: "Medium", audience: "CSO", scenario: "sc1", trigger: "Influenceable event gaining", evidence: "evi5",
      title: "Join the SG–ID data-flow working group",
      body: "The pact moved from Low to Medium and is a lever you can push. Submit cross-border use cases through the Singapore Business Federation before the text closes.",
      effect: { move: "m4", status: "active" } },
    { id: "a4", raised: "6d", urgency: "Medium", audience: "CEO", scenario: "sc1", trigger: "Event passed threshold", evidence: "ev6",
      title: "Bring the HCMC AI talent hub forward to Q1",
      body: "AI capex moved to High, so the talent crunch will arrive early. The hub pays off in all four futures, which makes it a no-regret move.",
      effect: { move: "m2", status: "active" } },
    { id: "a5", raised: "2d", urgency: "Medium", audience: "CSO", scenario: null, trigger: "Frame check", evidence: "nx2",
      title: "Add 'Sovereign compute capital' as a force",
      body: "Two of the last four discoveries don't fit any force, and both point at state-directed compute. Add the force in Signals and test it in the Matrix at the next review.",
      effect: { navigate: "/app/signals" } },
  ],
  // Route to target. lane: noregret | shaping | hedge. when: Now | 2027 | 2028 | 2029–30
  routes: {
    sc1: [
      { id: "m1", lane: "noregret", when: "Now", title: "Federated regional architecture: core platform", link: { kind: "option", ref: "st1" }, status: "active" },
      { id: "m2", lane: "noregret", when: "2027", title: "HCMC AI talent hub", link: { kind: "event", ref: "ev6" }, status: "planned" },
      { id: "m3", lane: "shaping", when: "Now", title: "Industry coalition for customs ratification", link: { kind: "event", ref: "ev5" }, status: "active", push: true },
      { id: "m4", lane: "shaping", when: "2027", title: "SG–ID data-flow working group", link: { kind: "event", ref: "evi5" }, status: "planned", push: true },
      { id: "m5", lane: "shaping", when: "2028", title: "Singapore single regional HQ", link: { kind: "signpost", ref: "sp1" }, status: "planned" },
      { id: "m6", lane: "shaping", when: "2029–30", title: "Premium consumer launch, Bangkok + Jakarta", link: { kind: "signpost", ref: "sp2" }, status: "planned" },
      { id: "h1", lane: "hedge", when: "2027", title: "Pre-qualified Vietnam hosting partner", link: { kind: "signpost", ref: "sp5" }, status: "held" },
      { id: "h2", lane: "hedge", when: "2028", title: "Minority stakes in local champions", link: { kind: "signpost", ref: "sp8" }, status: "held" },
      { id: "h3", lane: "hedge", when: "2027", title: "Indonesia country-JV playbook", link: { kind: "event", ref: "ev7" }, status: "held" },
    ],
  },
  // Initiatives the CSO can launch. kind: shape | influence | research | hedge.
  // control on each target = how much the company can move that event (shape > influence > watch).
  // wind: how the initiative plays in each scenario (helps | neutral | hurts).
  initiatives: [
    { id: "in1", kind: "shape", title: "Graduate AI fellowship with three Vietnamese universities",
      why: "Attrition in Ho Chi Minh City hit 24% last year, mostly to regional rivals. A paid fellowship with a two-year track builds loyalty before competitors can bid.",
      targets: [{ ref: "evo1", control: "shape" }], force: "Competition for young tech talent", pole: "Pressure eases",
      wind: { sc1: "helps", sc2: "helps", sc3: "helps", sc4: "helps" },
      owner: "CHRO", cost: "$1–2M / yr", time: "12–18 months",
      earlySign: "85% of the first cohort still with us after 12 months", stopIf: "Fewer than 40 fellows accepted by Q3 2027",
      evidence: [{ source: "HR attrition review FY2026.pdf", cite: "engineering attrition in Ho Chi Minh City reached 24% last year" }] },
    { id: "in2", kind: "influence", title: "Run a customs single-window pilot with two freight partners",
      why: "Ratification slipped to Low after the Philippine Senate deferred its vote. A working pilot gives the industry coalition proof that the protocol cuts clearance times.",
      targets: [{ ref: "ev5", control: "influence" }], force: "ASEAN trade and regulatory integration", pole: "Openness",
      wind: { sc1: "helps", sc2: "helps", sc3: "neutral", sc4: "neutral" },
      owner: "COO", cost: "$400–600K", time: "6–9 months",
      earlySign: "Pilot cuts clearance time by 30% on two lanes", stopIf: "No partner signs by end of Q1 2027",
      evidence: [{ source: "Inquirer", cite: "Philippine Senate defers vote on the ASEAN customs protocol to the 2027 session." }] },
    { id: "in3", kind: "influence", title: "Co-fund in-country AI compute with a regional cloud provider",
      why: "Local GPU capacity lets customers run AI without sending data offshore, which speeds enterprise adoption and fits Vietnam's draft hosting rules.",
      targets: [{ ref: "ev6", control: "influence" }, { ref: "evi4", control: "watch" }], force: "Pace of enterprise AI adoption in SEA", pole: "Adoption accelerates",
      wind: { sc1: "helps", sc2: "helps", sc3: "helps", sc4: "hurts" },
      owner: "CTO", cost: "$6–9M", time: "18–24 months",
      earlySign: "Three anchor customers sign capacity commitments", stopIf: "Vietnam's hosting decree is withdrawn",
      evidence: [{ source: "IDC", cite: "Q2 regional AI spend tracker revised up 34%; run-rate now $17.8B." }] },
    { id: "in4", kind: "research", title: "Map other suppliers for display panels and chips",
      why: "The Q3 briefing named these as our most concentrated supply risk, and the Entity List grew by 14 SEA firms. We need to know what switching would take before we have to.",
      question: "How many qualified non-China suppliers exist for our top 20 components, and how long would switching take?",
      informs: "Whether to arm the supplier hedge in 2027",
      targets: [{ ref: "ev4", control: "watch" }], force: "US–China technology decoupling", pole: "Decoupling deepens",
      wind: { sc1: "neutral", sc2: "helps", sc3: "neutral", sc4: "helps" },
      owner: "CPO", cost: "$150K", time: "3 months",
      earlySign: "Shortlist of qualified suppliers for 15 of 20 components", stopIf: "Done when the shortlist is delivered",
      evidence: [{ source: "Q3 FY2026 strategy briefing", cite: "display panels and chips are our most concentrated supply risk" }, { source: "FT", cite: "Commerce Department adds SEA subsidiaries to export-control list." }] },
    { id: "in5", kind: "hedge", title: "Local-currency pricing pilot in Indonesia and Vietnam",
      why: "We can't move exchange rates, and 78% of surveyed customers name currency swings as their top concern. Pricing in local currency protects demand if volatility keeps rising.",
      targets: [{ ref: "evk1", title: "78% of surveyed SEA customers name currency swings their top operating concern", control: "watch" }], force: "Volatility of SEA currencies", pole: "Higher volatility",
      wind: { sc1: "neutral", sc2: "helps", sc3: "helps", sc4: "helps" },
      owner: "CFO", cost: "$200–300K", time: "6 months",
      earlySign: "Churn in pilot accounts falls below the regional average", stopIf: "FX hedging costs exceed 2% of pilot revenue",
      evidence: [{ source: "Internal SEA Customer Survey", cite: "78% of respondents rated currency volatility as their top operating concern" }] },
    { id: "in6", kind: "research", title: "Quarterly read-out on Vietnam's hosting decree", more: true,
      why: "The local-hosting rule moved to High. A short quarterly read-out tells us early whether to trigger the hosting hedge.",
      question: "Which platforms fall under the 1M-user threshold, and when does enforcement start?",
      informs: "When to trigger the Vietnam hosting hedge (h1)",
      targets: [{ ref: "evi4", control: "watch" }], force: "ASEAN trade and regulatory integration", pole: "Fragmentation",
      wind: { sc1: "neutral", sc2: "helps", sc3: "helps", sc4: "helps" },
      owner: "General Counsel", cost: "$40K / yr", time: "Ongoing, quarterly",
      earlySign: "First read-out lands before the consultation closes", stopIf: "The decree is withdrawn",
      evidence: [{ source: "VnExpress", cite: "Ministry of Information publishes Decree 53 amendments for public consultation." }] },
  ],
  revision: {
    since: "Aug 12",
    items: [
      { kind: "Re-sequence", text: "Move the Singapore single HQ from 2028 to 2029, after the customs vote." },
      { kind: "New move", text: "Explore a sovereign-compute partnership in Vietnam, prompted by the two unfitted discoveries." },
      { kind: "Re-score", text: "Singapore-anchored expansion: in Pacific Connector, downgrade from robust to conditional." },
    ],
  },
};

(function () {
  const KEY = "scenaric.decisions.v1";
  const D = window.FM_DECISIONS;
  const initial = {
    target: "sc1",
    actions: Object.fromEntries(D.actions.map(a => [a.id, "pending"])),
    inbox: Object.fromEntries(D.inbox.map(n => [n.id, "pending"])),
    moves: {},
    initiatives: {},
    revision: "proposed",
  };
  let state;
  try { state = Object.assign({}, initial, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { state = initial; }
  const subs = new Set();
  const DS = {
    get: () => state,
    set: (patch) => { state = Object.assign({}, state, typeof patch === "function" ? patch(state) : patch); localStorage.setItem(KEY, JSON.stringify(state)); subs.forEach(f => f(state)); },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
  };
  window.DecisionStore = DS;
  window.useDecisions = function () {
    const [s, setS] = React.useState(DS.get());
    React.useEffect(() => DS.subscribe(setS), []);
    return [s, DS.set];
  };

  // Derived model — shared by Monitoring, Strategy and the briefing.
  const delta = (t) => t.hist[t.hist.length - 1] - t.hist[0];
  window.DecisionModel = {
    delta,
    lvl: (n) => D.levels[n],
    momentum(scId) {
      const contrib = D.tracked.filter(t => t.supports.includes(scId)).map(t => ({ t, score: delta(t) * t.impact })).filter(c => c.score !== 0).sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
      const score = contrib.reduce((s, c) => s + c.score, 0);
      const label = score >= 6 ? "Building" : score >= 2 ? "Edging up" : score <= -6 ? "Fading" : score <= -2 ? "Easing" : "Steady";
      return { score, label, contrib };
    },
    progress(scId) {
      const ev = D.tracked.filter(t => t.supports.includes(scId));
      let reached = 0;
      D.phases.forEach((_, i) => { const p = ev.filter(t => t.phase === i); if (p.length && p.every(t => t.hist[t.hist.length - 1] >= 3)) reached = i + 1; });
      return reached;
    },
    levers(scId) {
      const sup = D.tracked.filter(t => t.supports.includes(scId));
      const block = D.tracked.filter(t => !t.supports.includes(scId));
      return { shape: sup.filter(t => t.lever === "shape"), influence: sup.filter(t => t.lever === "influence"), watch: sup.filter(t => t.lever === "watch"), block };
    },
    health(scId) {
      const sup = D.tracked.filter(t => t.supports.includes(scId));
      const block = D.tracked.filter(t => !t.supports.includes(scId));
      const gaining = sup.filter(t => delta(t) > 0), weakening = sup.filter(t => delta(t) < 0);
      const blockersRising = block.filter(t => delta(t) > 0 && t.hist[t.hist.length - 1] < 4);
      const m = this.momentum(scId).score;
      const rivals = (window.FM_DATA.scenarios || []).filter(s => s.id !== scId && this.momentum(s.id).score >= 6);
      let label = "On course", tone = "low";
      if (m < 0 && rivals.length) { label = "Off course"; tone = "high"; }
      else if (weakening.some(t => t.impact >= 4) || blockersRising.length) { label = "At risk"; tone = "mid"; }
      else if (gaining.length <= weakening.length) { label = "Holding"; tone = "mid"; }
      return { label, tone, gaining, weakening, blockersRising, rivals };
    },
  };
})();
