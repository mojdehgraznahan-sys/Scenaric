// Scenaric v3 — scenarios first, then backcast. Seed data for the new screens.
// Loads after bc-data.js / bc2-data.js and reuses their scenarios, postcards, axes and events.
(function () {
  // Onboarding: what the research panel "finds" while the user answers.
  const RESEARCH = [
    { cat: "Competitors", text: "Two regional storage integrators expanded into Vietnam and the Philippines in the last two quarters." },
    { cat: "Regulation", text: "Indonesia is reviewing local-content thresholds for grid equipment." },
    { cat: "Market", text: "Utility storage tenders in ASEAN grew sharply year on year, led by Vietnam." },
    { cat: "Geopolitics", text: "US export-control consultations now mention grid power-electronics." },
    { cat: "Macro", text: "The dong broke its trading band twice this year." },
    { cat: "News", text: "ASEAN digital-economy framework negotiators closed two chapters ahead of schedule." },
  ];

  // Example answers, so a demo can click straight through.
  const EXAMPLE = {
    company: "Helios Grid", industry: "Energy",
    decision: "Whether and how to enter the Southeast Asian grid-storage market",
    owner: "The executive team, with board sign-off by Q2",
    o1: "Will SEA markets stay open to foreign firms, or close behind local-content rules?",
    o2: "Will the US–China split deepen and force the region to pick a side?",
    o3: "Will utilities trust AI-run grid software?",
    given: "Storage demand rises with renewables; the SEA middle class keeps growing",
    actors: "National utilities, Indonesia's investment ministry, Chinese inverter suppliers",
    good: "We're a top-3 storage supplier in SEA, with local partners in Indonesia and Vietnam and a third of revenue from the region",
    bad: "We built plants early, ownership rules tightened, and we sold at a loss",
  };

  // Why each world hangs together (Schwartz step 5: the scenario logic).
  const LOGIC = {
    sc1: "Open markets and aligned geopolitics reinforce each other: ASEAN integrates, one data framework lets utilities tender across borders, and capital stops hedging.",
    sc2: "Markets stay open, but rival blocs each push their own rules, so the region splinters into compliance regimes and speed beats scale.",
    sc3: "Calm between the blocs removes security pressure, but governments still want jobs at home, so access is traded for local production.",
    sc4: "Hardening blocs and closing markets feed each other: sanctions split the digital layer, ownership caps tighten and early assets get stranded.",
  };

  // Step 4–5 evidence behind the axes.
  const SHORTLIST = [
    { name: "Market openness", ends: "Closed ↔ Open", imp: "Hugely", unc: "Anyone's guess", from: "Your oracle question 1 · 9 signals" },
    { name: "Geopolitical alignment", ends: "Fragmented ↔ Aligned", imp: "Hugely", unc: "Hard to call", from: "Your oracle question 2 · 12 signals" },
    { name: "Enterprise AI adoption", ends: "Stalls ↔ Accelerates", imp: "A lot", unc: "Hard to call", from: "Your oracle question 3 · 7 signals" },
  ];
  const PAIRS = [
    { a: 0, b: 1, indep: true, differ: true, chosen: true, note: "Independent, and the four worlds differ sharply on how you'd enter." },
    { a: 0, b: 2, indep: true, differ: false, note: "Two of the four worlds come out nearly the same for your entry decision." },
    { a: 1, b: 2, indep: false, differ: true, note: "They move together: chip export controls drive both." },
  ];
  const PREDETERMINED = [
    "Storage demand rises with the renewables build-out",
    "The SEA middle class keeps growing",
    "Super-apps carry most digital sales",
  ];

  // The destination: the company's goal, reached by a different route in each world.
  const DEST = "By {Y}, {C} is a top-3 grid-storage supplier in Southeast Asia, with in-country partners in Indonesia and Vietnam and more than 30% of revenue from the region.";
  const MARKERS = ["Top-3 share in at least two national utility markets", "30%+ of revenue from SEA", "Regional business profitable within 3 years of entry"];
  const REACH = {
    sc1: ["Within reach", "#047857", "#ECFDF5"],
    sc2: ["Stretch", "#92400E", "#FFFBEB"],
    sc3: ["Stretch: only via a JV", "#92400E", "#FFFBEB"],
    sc4: ["Hardest: aim to stay positioned", "#B91C1C", "#FEF2F2"],
  };
  const ARRIVAL = {
    sc1: "Top-3 through one regional platform, serving utilities across borders.",
    sc2: "Top-3 in two markets, with country-certified product lines.",
    sc3: "Top-3 in Indonesia through the JV; thinner margins, protected position.",
    sc4: "Not top-3, but solvent, asset-light and first in line when blocs thaw.",
  };

  // Moves found by comparing the four routes. scs = the routes a move appears in.
  const MOVES = [
    { id: "m1", title: "Choose and pre-qualify a local partner in Indonesia", scs: ["sc1", "sc2", "sc3", "sc4"], why: "Speeds entry where markets are open; required where they close." },
    { id: "m2", title: "Build the platform as country modules on one core", scs: ["sc1", "sc2", "sc3", "sc4"], why: "Scales regionally when rules align, certifies per country when they split." },
    { id: "m3", title: "Dual-source inverters outside China", scs: ["sc1", "sc2", "sc3", "sc4"], why: "Cheap insurance in open worlds, survival in closed ones." },
    { id: "m4", title: "Commit to a regional hub plant", scs: ["sc1"], trigger: "e12", why: "Only pays off once one plant can serve every market." },
    { id: "m5", title: "Form the Indonesian JV and assemble in-country", scs: ["sc3"], trigger: "e38", why: "The price of entry once local-content rules bite." },
    { id: "m6", title: "Partner with one local challenger per market", scs: ["sc2"], trigger: "e22", why: "Fragmented rules reward whoever certifies fastest." },
    { id: "m7", title: "Contract capacity instead of owning plants", scs: ["sc4"], trigger: "e43", why: "Owned plants get stranded when blocs harden." },
    { id: "m8", title: "Bid in cross-border utility tenders", scs: ["sc1", "sc2"], trigger: "e14", why: "Open markets make regional tenders the fastest route to scale." },
  ];

  window.V3 = { RESEARCH, EXAMPLE, LOGIC, SHORTLIST, PAIRS, PREDETERMINED, DEST, MARKERS, REACH, ARRIVAL, MOVES };
})();
