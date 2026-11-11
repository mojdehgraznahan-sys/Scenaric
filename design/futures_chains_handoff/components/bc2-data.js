// Backcast v2 — AI-first futures. Extends window.BC (bc-data.js must load first).
(function () {
  const BC = window.BC;
  const KB = { signals: 42, sources: 11, docs: 6 };
  const AXES = { x: { name: "Market openness", lo: "Closed markets", hi: "Open markets" }, y: { name: "Geopolitical alignment", lo: "Fragmented", hi: "Aligned" } };
  const QUAD = { sc1: { x: "hi", y: "hi" }, sc2: { x: "hi", y: "lo" }, sc3: { x: "lo", y: "hi" }, sc4: { x: "lo", y: "lo" } };
  const GRID_ORDER = ["sc3", "sc1", "sc4", "sc2"];
  const SIGNALS = {
    sc1: ["ASEAN DEFA negotiations close two chapters ahead of schedule", "Three utilities pilot a shared cross-border tender portal", "US–China trade talks resume with a standing working group"],
    sc2: ["Vietnam drafts data-residency rules stricter than the regional baseline", "Local battery integrators win two large tenders in the Philippines", "Singapore and Indonesia publish AI governance frameworks that don't align"],
    sc3: ["Indonesia floats raising local-content thresholds for grid equipment", "Thailand offers tax holidays for in-country storage assembly", "ASEAN–China dialogue lowers tone on security screening"],
    sc4: ["US expands export-control consultations to power electronics", "Indonesia schedules a foreign-ownership review for energy tech", "Two hyperscalers pause SEA region expansion citing sanctions risk"],
  };
  const DESIR = [[1, "Must avoid", "#B91C1C"], [2, "Undesirable", "#C2410C"], [3, "Could live with", "#4B5563"], [4, "Desirable", "#047857"], [5, "Ideal", "#047857"]];
  function desirClass(v) { return v >= 4 ? "want" : v === 3 ? "live" : v ? "avoid" : "live"; }

  const EXTRA = [
    { id: "e15", sc: "sc1", t: 0.95, title: "Regional grid-interconnect tenders open to all ASEAN bidders", forces: ["ASEAN integration"], why: "Open tenders are the moment one market becomes real for utilities.", indicator: "Interconnect tender rules", threshold: "First open regional tender awarded", influence: "some", move: "Pre-qualify in the three largest grids" },
    { id: "e16", sc: "sc1", t: 0.72, title: "Regional green-finance taxonomy adopted", forces: ["Capital flows"], why: "One taxonomy lets lenders fund cross-border storage at scale.", indicator: "Taxonomy adoption", threshold: "Adopted by 6 members", influence: "some", move: "Certify our storage line under the draft taxonomy" },
    { id: "e17", sc: "sc1", t: 0.3, title: "Vietnam fast-tracks cross-border power purchase pilots", forces: ["ASEAN integration", "Energy demand"], why: "Pilots show governments that shared grids work.", indicator: "PPA pilot approvals", threshold: "2 pilots approved", influence: "high", move: "Offer storage for one pilot at cost" },
    { id: "e18", sc: "sc1", t: 0.08, title: "ASEAN agrees a timetable for the digital economy framework", forces: ["Data rules"], why: "A dated timetable is what lets the rest follow.", indicator: "DEFA timetable", threshold: "Signed timetable", influence: "none", move: "" },
    { id: "e25", sc: "sc2", t: 0.93, title: "Regional players split into country-certified product lines", forces: ["Local competition", "AI regulation"], why: "Once products are certified per country, fragmentation is permanent.", indicator: "Product certifications", threshold: "Top 5 rivals run 3+ variants", influence: "some", move: "Design the platform for per-country modules" },
    { id: "e26", sc: "sc2", t: 0.68, title: "Mutual-recognition talks on AI rules collapse", forces: ["AI regulation", "Geopolitical alignment"], why: "Without recognition, each regime hardens on its own.", indicator: "ASEAN AI working group", threshold: "Talks suspended", influence: "none", move: "" },
    { id: "e27", sc: "sc2", t: 0.45, title: "Singapore and Malaysia launch rival data sandboxes", forces: ["Data rules"], why: "Competing sandboxes pull vendors in two directions.", indicator: "Sandbox launches", threshold: "Both live with no interoperability", influence: "some", move: "Join both sandboxes with one team" },
    { id: "e28", sc: "sc2", t: 0.05, title: "First national AI act passes in the region", forces: ["AI regulation"], why: "The first act sets a template others copy or reject.", indicator: "National AI legislation", threshold: "Act passed", influence: "none", move: "" },
    { id: "e35", sc: "sc3", t: 0.93, title: "Joint ventures become the only route to utility contracts", forces: ["Protectionism", "Ownership rules"], why: "When JVs are required, partnership quality decides who competes.", indicator: "Utility award structure", threshold: "90% of awards to JVs", influence: "some", move: "Lock in our preferred JV partner" },
    { id: "e36", sc: "sc3", t: 0.65, title: "Indonesia and Thailand subsidise domestic storage champions", forces: ["Protectionism", "Industrial policy"], why: "Subsidies make local production cheaper than imports.", indicator: "Subsidy schemes", threshold: "Two national schemes live", influence: "some", move: "Position the JV to qualify for the subsidy" },
    { id: "e37", sc: "sc3", t: 0.4, title: "Tariffs rise on finished grid equipment, components stay free", forces: ["Protectionism", "Supply chain"], why: "Tiered tariffs push assembly in-country.", indicator: "Tariff schedules", threshold: "Finished-goods tariff ≥ 15%", influence: "none", move: "" },
    { id: "e38", sc: "sc3", t: 0.05, title: "Indonesia announces a review of energy local-content rules", forces: ["Protectionism"], why: "The review opens the door to higher thresholds.", indicator: "Ministry announcements", threshold: "Review formally opened", influence: "some", move: "Submit evidence to the review" },
    { id: "e45", sc: "sc4", t: 0.95, title: "Foreign-owned plants sold at a loss as blocs harden", forces: ["Decoupling", "Ownership rules"], why: "Stranded assets are the end state of the curtain.", indicator: "Asset disposals", threshold: "3 foreign plants sold below book", influence: "none", move: "Keep capacity contracted, not owned" },
    { id: "e46", sc: "sc4", t: 0.72, title: "ASEAN members forced to pick a tech bloc for grid control", forces: ["Decoupling", "Geopolitical alignment"], why: "Bloc choice splits the market into two incompatible halves.", indicator: "Grid-control procurement rules", threshold: "4 members exclude one bloc", influence: "none", move: "Certify controls for both blocs" },
    { id: "e47", sc: "sc4", t: 0.3, title: "Strait incident triggers emergency export controls", forces: ["Geopolitical alignment", "Supply chain"], why: "A shock turns slow decoupling into a sudden one.", indicator: "Emergency control notices", threshold: "Controls issued within 30 days of incident", influence: "none", move: "Hold 6 months of critical inventory" },
    { id: "e48", sc: "sc4", t: 0.08, title: "US advances outbound-investment screening for energy tech", forces: ["Decoupling", "Capital flows"], why: "Screening is the first brake on capital flowing into the region.", indicator: "Congressional bills", threshold: "Bill passes committee", influence: "none", move: "" },
  ];
  const POOL = BC.EVENTS.concat(EXTRA);

  function chainSize(yrs) { return Math.min(3 * yrs, yrs + 2); }
  function spread(evs, S, Y) {
    const yrs = Math.max(1, Y - S), m = evs.length;
    return evs.slice().sort((a, b) => a.t - b.t).map((e, i) => { const year = S + Math.max(1, Math.ceil((i + 1) * yrs / m)); return { ...e, t: (year - S) / yrs }; });
  }
  function buildChain(sc, S, Y) {
    const n = chainSize(Math.max(1, Y - S));
    const pool = POOL.filter(e => e.sc === sc).sort((a, b) => a.t - b.t);
    let pick = pool;
    if (pool.length > n) { pick = []; for (let i = 0; i < n; i++) pick.push(pool[Math.round(i * (pool.length - 1) / (n - 1))]); }
    return spread(pick.map(e => ({ ...e, L: undefined, I: undefined })), S, Y);
  }
  function yearCounts(evs, S, Y) { const c = {}; evs.forEach(e => { const y = BC.yearOf(e.t, S, Y); c[y] = (c[y] || 0) + 1; }); return c; }

  Object.assign(BC, { KB, AXES, QUAD, GRID_ORDER, SIGNALS, DESIR, desirClass, EXTRA, POOL, chainSize, spread, buildChain, yearCounts });
})();
