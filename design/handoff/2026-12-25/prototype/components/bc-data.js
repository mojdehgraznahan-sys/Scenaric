// Backcast flow — seed data. No calendar years in copy: every year is derived from the onboarding horizon.
// {Y} = destination year, {S} = start year. Event timing is stored as t (0 = now, 1 = destination).
(function () {
  const HORIZONS = ["1-2 years", "3-5 years", "5-10 years", "10+ years"];
  function horizonRange(h) {
    const n = String(h || "").match(/\d+/g);
    if (!n) return [5, 10];
    const lo = +n[0];
    const hi = /\+/.test(h) ? lo + 5 : +n[n.length - 1];
    return [lo, Math.max(lo, hi)];
  }
  function yearOptions(h, start) { const [lo, hi] = horizonRange(h); const o = []; for (let i = lo; i <= hi; i++) o.push(start + i); return o; }
  function fmt(s, Y, S) { return String(s || "").replace(/\{Y\}/g, Y).replace(/\{S\}/g, S); }
  function yearOf(t, S, Y) { return S + Math.max(1, Math.min(Y - S, Math.round(t * (Y - S)))); }

  const PROJECT = { name: "APAC Expansion", company: "Helios Grid", focal: "How should we approach SEA market entry given geopolitical uncertainty over the next {H}?" };

  const SCENARIOS = [
    { id: "sc1", name: "Pacific Connector", color: "#10B981", tagline: "Open markets, aligned geopolitics", summary: "ASEAN works as one trade bloc, multilateral rules hold, and AI productivity is broadly shared." },
    { id: "sc2", name: "Fragmented Frontier", color: "#F97316", tagline: "Open markets, misaligned politics", summary: "Markets stay open but rules splinter. Several AI stacks, several compliance regimes. Speed beats scale." },
    { id: "sc3", name: "Walled Gardens", color: "#3B82F6", tagline: "Closed markets, aligned geopolitics", summary: "Détente abroad, protectionism at home. Local-for-local becomes the price of entry." },
    { id: "sc4", name: "Bamboo Curtain", color: "#EF4444", tagline: "Closed markets, fragmented politics", summary: "Blocs harden and decoupling accelerates. Capital committed early is stranded." },
  ];
  const DESIRABILITY = { sc1: "want", sc2: "live", sc3: "live", sc4: "avoid" };

  const POSTCARDS = {
    sc1: { headline: "ASEAN trades like one market", story: "It is {Y}. A grid-storage contract signed in Jakarta clears customs in Manila the same week. Data moves under one regional framework, and utilities tender across borders. The US–China truce that looked fragile when we started has held long enough for capital to stop hedging.", day: "A utility buyer in Hanoi compares three bids from three countries in one portal and picks on lifetime cost, not origin.", us: "We are the default storage partner for two national utilities, running one regional platform with light local edges." },
    sc2: { headline: "Open doors, different locks", story: "It is {Y}. Every market is open, but no two speak the same compliance language. Vietnam and Indonesia went separate ways on data, and three AI rulebooks now apply in the region. Local challengers win because they ship faster than regional giants can certify.", day: "A project manager keeps four compliance checklists open for one cross-border install.", us: "We win where we built modular, country-certified products early. Our single-platform bets underperform." },
    sc3: { headline: "Build here or don't sell here", story: "It is {Y}. Relations between the blocs have thawed, but every government wants factories and data at home. Local-content rules for grid equipment reached sixty percent. Partnerships, not exports, decide who competes.", day: "A procurement officer rejects the cheapest bid because it fails the local-content audit.", us: "Our Indonesian JV carries the business. Margins are thinner, but the position is protected." },
    sc4: { headline: "The curtain came down", story: "It is {Y}. Sanctions now reach every hyperscale cloud region in Southeast Asia, and export controls cover grid power-electronics. Indonesia tightened its ownership cap after the last review. Firms that committed plants early sold them at a loss.", day: "A plant manager waits nine months for inverters that used to arrive in six weeks.", us: "We stayed asset-light, so we're bruised but solvent. Rivals with fixed plants are exiting." },
  };

  // influence: can we move this event? high | some | none
  const EVENTS = [
    { id: "e11", sc: "sc1", t: 0.85, title: "ASEAN single digital market goes live", forces: ["ASEAN integration", "Data rules"], why: "Cross-border tenders need one data framework first.", indicator: "DEFA ratifications", threshold: "8 of 10 members ratified", influence: "some", move: "Join the industry working group drafting energy-data annexes" },
    { id: "e12", sc: "sc1", t: 0.6, title: "Indonesia lifts the foreign-ownership cap for energy tech", forces: ["Ownership rules"], why: "Regional scale is impossible while the largest market caps foreign stakes.", indicator: "Investment negative-list revisions", threshold: "Cap raised to 67% or more", influence: "some", move: "Fund a joint position paper with two utility partners for the ownership review" },
    { id: "e13", sc: "sc1", t: 0.4, title: "US–China tariff truce becomes a multi-year deal", forces: ["Geopolitical alignment"], why: "Capital won't commit regionally while tariffs swing every quarter.", indicator: "Tariff schedule changes", threshold: "No escalation for 4 quarters", influence: "none", move: "Keep supplier contracts dual-sourced until the deal is signed" },
    { id: "e14", sc: "sc1", t: 0.2, title: "ASEAN customs harmonisation milestone met on time", forces: ["ASEAN integration"], why: "The first visible proof that integration is real.", indicator: "Customs milestone status", threshold: "Signed on schedule", influence: "none", move: "" },
    { id: "e21", sc: "sc2", t: 0.8, title: "Three incompatible AI compliance regimes settle in the region", forces: ["AI regulation", "Geopolitical alignment"], why: "Splintered rules lock in once each bloc certifies its own stack.", indicator: "National AI acts passed", threshold: "3 regimes with no mutual recognition", influence: "none", move: "Build a compliance layer that can switch per country" },
    { id: "e22", sc: "sc2", t: 0.55, title: "Vietnam and Indonesia adopt diverging data-residency laws", forces: ["Data rules"], why: "The two biggest growth markets set the pattern others follow.", indicator: "Data-residency rulings", threshold: "Final rules differ on storage location", influence: "some", move: "Brief both ministries on a shared residency standard via the chamber of commerce" },
    { id: "e23", sc: "sc2", t: 0.35, title: "Local challengers win 40% of utility tenders", forces: ["Local competition"], why: "Fragmentation rewards whoever certifies fastest.", indicator: "Tender award share", threshold: "Local share ≥ 40%", influence: "high", move: "Partner with one local challenger per market instead of competing head-on" },
    { id: "e24", sc: "sc2", t: 0.15, title: "Dong volatility breaches its band two years running", forces: ["Currency volatility"], why: "Sustained volatility makes buyers favour local suppliers.", indicator: "VND trading band", threshold: "Band breached 2 years in a row", influence: "none", move: "" },
    { id: "e31", sc: "sc3", t: 0.8, title: "Local-content rules reach 60% for grid equipment", forces: ["Protectionism"], why: "Once content rules bite, only in-country production can bid.", indicator: "Local-content regulation", threshold: "60% threshold enacted", influence: "none", move: "Pre-qualify a local assembly partner in Indonesia" },
    { id: "e32", sc: "sc3", t: 0.5, title: "Indonesia mandates in-country data processing", forces: ["Data rules", "Protectionism"], why: "Data localisation is the first step towards production localisation.", indicator: "Data-processing regulation", threshold: "Mandate published", influence: "some", move: "" },
    { id: "e33", sc: "sc3", t: 0.3, title: "ASEAN–China détente reduces security screening", forces: ["Geopolitical alignment"], why: "Without détente, protectionism tips into the Bamboo Curtain instead.", indicator: "Security screening cases", threshold: "Screenings down 30% year on year", influence: "none", move: "" },
    { id: "e34", sc: "sc3", t: 0.12, title: "Indonesian data-residency ruling upheld on appeal", forces: ["Data rules"], why: "The court result sets the precedent for later mandates.", indicator: "Court ruling", threshold: "Ruling upheld", influence: "none", move: "" },
    { id: "e41", sc: "sc4", t: 0.85, title: "Cloud sanctions cover every SEA hyperscale region", forces: ["Decoupling"], why: "Stranding happens when the digital layer splits, not just trade.", indicator: "Cross-border cloud sanctions", threshold: "All major regions covered", influence: "none", move: "Keep a second cloud stack certified and ready to switch" },
    { id: "e42", sc: "sc4", t: 0.6, title: "Indonesia tightens the ownership cap to 49% after its review", forces: ["Ownership rules"], why: "This is what turns early plants into forced sales.", indicator: "Investment negative-list revisions", threshold: "Cap cut to 49%", influence: "some", move: "Lobby through the JV partner to grandfather existing stakes" },
    { id: "e43", sc: "sc4", t: 0.4, title: "US export controls extend to grid power-electronics", forces: ["Decoupling", "Supply chain"], why: "Controls on inverters cut the supply chain before the market closes.", indicator: "Export-control lists", threshold: "Power-electronics listed", influence: "some", move: "Qualify a non-Chinese inverter supplier this year" },
    { id: "e44", sc: "sc4", t: 0.2, title: "Third tariff escalation in twelve months", forces: ["Geopolitical alignment"], why: "Repeated escalation is the first sign the truce is over.", indicator: "Tariff schedule changes", threshold: "3 escalations in 12 months", influence: "none", move: "" },
  ];
  const STATUS = { e14: "approaching", e24: "fired", e44: "fired", e22: "approaching", e34: "approaching", e43: "approaching" };

  function defaultStance(ev, desir) {
    const d = desir[ev.sc];
    if (ev.influence === "none") return d === "avoid" ? "prepare" : "watch";
    if (d === "want") return "promote";
    if (d === "avoid") return "prevent";
    return ev.move ? "prepare" : "watch";
  }

  window.BC = { HORIZONS, horizonRange, yearOptions, fmt, yearOf, PROJECT, SCENARIOS, DESIRABILITY, POSTCARDS, EVENTS, STATUS, defaultStance };
})();
