// Scenaric.ai — APAC Expansion 2030 demo content
// Based on Peter Schwartz's 9-step methodology

window.FM_DATA = {
  project: {
    name: "APAC Expansion 2030",
    role: "Owner",
    focal_question: "How should we approach SEA market entry given geopolitical uncertainty over the next 5-10 years?",
    horizon: "5–10 years",
    industry: "Technology",
    summary: "Strategic planning for Southeast Asia expansion across Indonesia, Vietnam, Philippines, and Thailand markets.",
    created: "Feb 14, 2026",
  },
  projects: [
    {
      id: "proj_apac",
      name: "APAC Expansion 2030",
      focal_question: "How should we approach SEA market entry given geopolitical uncertainty over the next 5-10 years?",
      horizon: "5–10 years",
      industry: "Technology",
      stepsComplete: 4,
      lastEdited: "2026-07-05T14:20:00Z",
      archived: false,
    },
    {
      id: "proj_supply",
      name: "Supply Chain Disruption Planning",
      focal_question: "How resilient does our APAC supply chain need to be against a 2027-2030 disruption event?",
      horizon: "3–5 years",
      industry: "Manufacturing",
      stepsComplete: 2,
      lastEdited: "2026-06-28T09:05:00Z",
      archived: false,
    },
    {
      id: "proj_ai_reg",
      name: "AI Regulation Outlook",
      focal_question: "How will AI regulation reshape our product roadmap and go-to-market over the next 5 years?",
      horizon: "5 years",
      industry: "Technology",
      stepsComplete: 0,
      lastEdited: "2026-07-07T11:40:00Z",
      archived: false,
    },
    {
      id: "proj_talent",
      name: "2026 Talent Strategy Review",
      focal_question: "What workforce model best positions us for a 3-5 year horizon of hybrid work and AI-augmented roles?",
      horizon: "3–5 years",
      industry: "Technology",
      stepsComplete: 8,
      lastEdited: "2026-05-02T16:00:00Z",
      archived: true,
    },
  ],
  stats: {
    sources: 12, interviews: 5, insights: 48, voices: 9,
    signals: 23, scenarios: 4, indicators: 11,
  },
  sources: [
    { id: "s1", name: "2025 Annual Strategy Review.pdf", type: "doc", status: "Complete", progress: 100 },
    { id: "s2", name: "CEO Interview — Jan Oosterom.mp3", type: "audio", status: "Processing", progress: 62 },
    { id: "s3", name: "McKinsey APAC Outlook Q4.pdf", type: "doc", status: "Complete", progress: 100 },
    { id: "s4", name: "Internal SEA Customer Survey.csv", type: "survey", status: "Complete", progress: 100 },
    { id: "s5", name: "ASEAN Trade Policy Brief.pdf", type: "doc", status: "Complete", progress: 100 },
  ],
  interviews: [
    {
      id: "i1", initials: "JO", name: "Jan Oosterom", role: "CEO · 18 min",
      avatar_bg: "#E5E7EB", avatar_fg: "#6B7280",
      tag: "Political", status: "Processing",
      quote: "The biggest unknown is how fast regulation will shift in key markets."
    },
    {
      id: "i2", initials: "SC", name: "Sarah Chen", role: "COO · Transcript",
      avatar_bg: "#DBEAFE", avatar_fg: "#1D4ED8",
      tag: "Social", status: "Complete",
      quote: "Our workforce doesn't have the skills for the AI transition we're planning."
    },
    {
      id: "i3", initials: "MR", name: "Maya R.", role: "VP Strategy · 24 min",
      avatar_bg: "#EDE9FE", avatar_fg: "#6D28D9",
      tag: "Economic", status: "Complete",
      quote: "Currency volatility could swing margins by ten points either way."
    },
  ],
  // AI-extracted insights — unified shape across Docs/Audio/Survey/Web.
  // category = STEEP category or "local_actor" (Key Force, not yet a driving force).
  extracted_insights: [
    {"id":"ei6","source_type":"Docs","category":"Social","actor_type":null,"confidence":"Medium","source_name":"HR attrition review FY2026.pdf","quote":"engineering attrition in Ho Chi Minh City reached 24% last year, mostly to regional competitors","paraphrase":"Engineering attrition in Ho Chi Minh City hit 24% last year, mostly to regional competitors."},
    {"id":"ei7","source_type":"Web","category":"Ecological","actor_type":null,"confidence":"Medium","source_name":"insurancejournal.com/asia-coastal-cover","quote":"two reinsurers have stopped writing new flood cover for coastal Java industrial estates","paraphrase":"Two reinsurers have stopped writing new flood cover for coastal Java industrial estates."},
    { id: "ei1", source_type: "Audio", category: "local_actor", actor_type: "Supplier", confidence: "High",
      source_name: "quarterly-strategy-briefing-q3-fy2026.mp3",
      quote: "display panels and semiconductors are still our most concentrated risk categories",
      paraphrase: "Display panels and semiconductors are the most concentrated supply chain risk categories." },
    { id: "ei2", source_type: "Audio", category: "local_actor", actor_type: "Customer", confidence: "High",
      source_name: "quarterly-strategy-briefing-q3-fy2026.mp3",
      quote: "Vietnam and Indonesia remain the strongest growth opportunities",
      paraphrase: "Vietnam and Indonesia are seen as the strongest growth opportunities for Southeast Asia market entry." },
    { id: "ei3", source_type: "Docs", category: "Political", actor_type: null, confidence: "Medium",
      source_name: "01_market-entry-southeast-asia-2027.pdf",
      quote: "regulatory alignment across ASEAN member states remains inconsistent",
      paraphrase: "Inconsistent regulatory alignment across ASEAN states is a macro uncertainty for market entry timing." },
    { id: "ei4", source_type: "Survey", category: "Economic", actor_type: null, confidence: "High",
      source_name: "Internal SEA Customer Survey.csv",
      quote: "78% of respondents rated currency volatility as their top operating concern",
      paraphrase: "Currency volatility is the top operating concern for the majority of surveyed customers." },
    { id: "ei5", source_type: "Web", category: "Technology", actor_type: null, confidence: "Medium",
      source_name: "reuters.com/asia-ai-infrastructure",
      quote: "regional cloud providers are racing to localise AI infrastructure",
      paraphrase: "Localisation of AI infrastructure among regional cloud providers is accelerating." },
  ],
  insights: [
    "Supply chain resilience flagged by 78% of managers as most critical uncertainty for the next 3 years.",
    "Indonesian protectionism cited in 4 of 5 executive interviews as accelerating risk.",
    "Gen Z hiring expectations diverge sharply from current compensation framework.",
  ],
  signals: [
    { id: "sg1", poles: ["Tariffs soften", "Tariffs bite harder"], category: "Political", source: "Reuters",  title: "Cost of EU carbon border tariffs for SEA exporters", impact: 5, uncertainty: "High", origin: "research", body: "How hard the EU's carbon border charges bite on carbon-intensive exports from SEA supply chains as the definitive phase starts." },
    { id: "sg2", poles: ["Adoption stalls", "Adoption accelerates"], category: "Technology", source: "Gartner",  title: "Pace of enterprise AI adoption in SEA", impact: 5, uncertainty: "Medium", origin: "kb", fromInsights: ["ei5"], body: "How fast SEA enterprises move AI from pilots into core operations, and who captures the productivity gains." },
    { id: "sg3", poles: ["Expectations revert", "Talent war intensifies"], category: "Social", source: "Deloitte",     title: "Competition for young tech talent", impact: 4, uncertainty: "Medium", origin: "research", body: "Whether under-30 tech workers keep pushing for purpose and flexibility over pay, or settle back as hiring cools." },
    { id: "sg4", poles: ["Decoupling reverses", "Decoupling deepens"], category: "Political", source: "FT",        title: "US–China technology decoupling", impact: 5, uncertainty: "High", origin: "kb", fromInsights: ["ei1", "ei5"], body: "How far the split between US and Chinese technology stacks forces companies in SEA to choose sides on cloud, chips and standards." },
    { id: "sg5", poles: ["Growth stalls", "Growth accelerates"], category: "Economic", source: "World Bank", title: "Growth of SEA's middle class", impact: 4, uncertainty: "Low", origin: "kb", fromInsights: ["ei2"], body: "How quickly disposable income rises in Indonesia, Vietnam and the Philippines, and with it demand for premium categories." },
    { id: "sg6", poles: ["Costs contained", "Costs surge"], category: "Ecological", source: "IPCC",     title: "Cost of climate risk for coastal SEA operations", impact: 4, uncertainty: "High", origin: "research", body: "How much physical-risk premiums, insurance and adaptation spending add to running coastal sites and data centres." },
    { id: "sg7", poles: ["Channel fragments", "Channel concentrates"], category: "Technology", source: "IDC",      title: "Concentration of SEA commerce in super-apps", impact: 3, uncertainty: "Low", origin: "research", body: "Whether digital commerce keeps consolidating into a few super-apps (over 70% today) or spreads back across channels." },
    { id: "sg8", poles: ["Fragmentation", "Openness"], poleAliases: { "Harmonisation resumes": "b" }, category: "Political", source: "Nikkei",    title: "ASEAN trade and regulatory integration", impact: 4, uncertainty: "High", origin: "kb", fromInsights: ["ei3"], body: "Whether ASEAN states converge on shared customs and regulatory rules, or keep fragmenting into bilateral deals." },
    { id: "sg9", poles: ["Volatility eases", "Higher volatility"], category: "Economic", source: "Bloomberg",  title: "Volatility of SEA currencies", impact: 4, uncertainty: "High", origin: "kb", fromInsights: ["ei4"], body: "How large FX swings get across SEA currencies; moves of 10–15% reshape unit economics for cross-border operations." },
  ],
  // Events: single occurrences, past (observed) or future (possible). Linked to forces via `links`;
  // `toward` names which end of the force the event pushes it. Likelihood applies to possible events only.
  events: [
    { id: "ev1", category: "Economic", body: "Foreign firms can now hold majority stakes in Indonesian e-commerce operators without a local partner.", status: "observed", date: "Feb 2026", title: "Indonesia raises e-commerce foreign-ownership cap to 67%", impact: 3, source: "Reuters", links: [{ sigId: "sg8", toward: "Openness" }] },
    { id: "ev2", category: "Political", body: "Brussels locks the dates for full CBAM charges, removing the last ambiguity on when importers start paying.", status: "observed", date: "Mar 2026", title: "EU confirms CBAM definitive phase timetable", impact: 4, source: "Reuters", links: [{ sigId: "sg1", toward: "Tariffs bite harder" }] },
    { id: "ev3", category: "Economic", body: "The central bank let the dong slip past its managed band for the first time since 2015.", status: "observed", date: "May 2026", title: "Vietnam dong breaks the 12% trading band", impact: 3, source: "Bloomberg", indicatorId: "in5", links: [{ sigId: "sg9", toward: "Higher volatility" }] },
    { id: "ev4", category: "Political", body: "Export controls now reach SEA-registered subsidiaries, forcing supply-chain audits across the region.", status: "observed", date: "Jul 2026", title: "US adds 14 SEA-based firms to the Entity List", impact: 4, source: "FT", indicatorId: "in2", links: [{ sigId: "sg4", toward: "Decoupling deepens" }] },
    { id: "ev5", category: "Political", body: "All ten member states complete ratification, enabling a single customs window across the bloc.", status: "possible", date: "2027", title: "ASEAN customs harmonisation clears final ratification", likelihood: "Medium", impact: 4, indicatorId: "in1", links: [{ sigId: "sg8", toward: "Harmonisation resumes" }] },
    { id: "ev6", category: "Technology", body: "Regional enterprise AI spend crosses a scale where local talent and compute become the binding constraint.", status: "possible", date: "2027", title: "Enterprise AI capex in SEA passes $20B", likelihood: "Medium", impact: 3, indicatorId: "in4", links: [{ sigId: "sg2", toward: "Adoption accelerates" }] },
    { id: "ev7", category: "Political", body: "Personal and transaction data must be stored and processed inside Indonesia, with no offshore mirror.", status: "possible", date: "2027–28", title: "Indonesia mandates in-country data residency", likelihood: "High", impact: 4, indicatorId: "in3", links: [{ sigId: "sg8", toward: "Fragmentation" }, { sigId: "sg4", toward: "Decoupling deepens" }] },
    { id: "ev8", category: "Political", body: "Washington and Beijing agree a phased rollback of tariffs imposed since 2018.", status: "possible", date: "2028", title: "US–China tariff climbdown", likelihood: "Low", impact: 5, links: [{ sigId: "sg4", toward: "Decoupling reverses" }] },
    { id: "ev9", category: "Political", body: "A blockade cuts off leading-edge semiconductor supply for months, stalling hardware-dependent roadmaps.", status: "possible", wildcard: true, date: "Any time", title: "Taiwan Strait blockade halts advanced-chip supply", likelihood: "Low", impact: 5, precursor: "War-risk insurance premiums on strait shipping", links: [{ sigId: "sg4", toward: "Decoupling deepens" }, { sigId: "sg2", toward: "Adoption stalls" }] },
    { id: "ev10", category: "Ecological", body: "A single flood event disables Jakarta's port and data centres for weeks.", status: "possible", wildcard: true, date: "Any time", title: "Catastrophic Jakarta coastal flood", likelihood: "Low", impact: 5, precursor: "Reinsurers withdrawing coastal Java cover", links: [{ sigId: "sg6", toward: "Costs surge" }] },
    { id: "ev11", category: "Technology", body: "A regulator forces a dominant super-app to separate payments, commerce and logistics.", status: "possible", wildcard: true, date: "Any time", title: "Regulator-ordered break-up of a dominant super-app", likelihood: "Low", impact: 4, precursor: "Competition authority opens a structural-remedy inquiry", links: [{ sigId: "sg7", toward: "Channel fragments" }] },
    // Drawn from Knowledge Base insights (fromInsight = extracted_insights id).
    { id: "evk1", category: "Economic", status: "observed", date: "Sep 2026", source: "Internal SEA Customer Survey", origin: "kb", fromInsight: "ei4", title: "78% of surveyed SEA customers name currency swings their top operating concern", body: "Customers are already pricing FX risk into how they buy, which squeezes cross-border margins.", impact: 3, links: [{ sigId: "sg9", side: "b", toward: "Higher volatility" }] },
    { id: "evk2", category: "Political", status: "observed", date: "Q3 2026", source: "Q3 FY2026 strategy briefing", origin: "kb", fromInsight: "ei1", title: "Q3 briefing names display panels and chips as our most concentrated supply risk", body: "The two categories most exposed to export controls are also the ones with the fewest alternative suppliers.", impact: 4, links: [{ sigId: "sg4", side: "b", toward: "Decoupling deepens" }] },
    { id: "evk3", category: "Technology", status: "possible", date: "2027", likelihood: "Medium", origin: "kb", fromInsight: "ei5", title: "A regional cloud provider launches in-country AI compute in Indonesia and Vietnam", body: "Local GPU capacity would let enterprises run AI workloads without sending data offshore.", impact: 3, links: [{ sigId: "sg2", side: "b", toward: "Adoption accelerates" }] },
    // Inbox: events not yet tied to a force (links: []).
    { id: "evi1", category: "Social", status: "observed", date: "Aug 2026", source: "Bangkok Post", title: "Thailand launches 10-year visas for foreign tech workers", body: "Long-stay visas with tax breaks, aimed at pulling regional tech talent to Bangkok.", impact: 3, links: [] },
    { id: "evi2", category: "Political", status: "possible", date: "2027", likelihood: "Medium", title: "Malaysia caps foreign ownership of data centres at 49%", body: "Hyperscalers would need a local majority partner for any new capacity.", impact: 4, links: [] },
    { id: "evi3", category: "Political", status: "observed", date: "Jun 2026", source: "Inquirer", title: "Philippines passes a digital-services tax on foreign platforms", body: "A 12% VAT now applies to foreign streaming, ads and marketplace fees.", impact: 3, links: [] },
    { id: "evi4", category: "Technology", status: "possible", date: "2027–28", likelihood: "High", title: "Vietnam requires local hosting for platforms above 1M users", body: "Large platforms must keep user data and core services on in-country servers.", impact: 4, links: [] },
    { id: "evi5", category: "Political", status: "possible", date: "2028", likelihood: "Low", title: "Singapore and Indonesia sign a cross-border data-flow pact", body: "Certified firms could move data freely between the two markets under shared rules.", impact: 4, links: [] },
  ],
  scenarios: [
    {
      id: "sc1", name: "Pacific Connector", quadrant: "TR", color: "#10B981",
      tagline: "Open markets + aligned geopolitics",
      summary: "ASEAN consolidates as a unified trade bloc; multilateral institutions hold; AI productivity is broadly captured. Our expansion runs ahead of plan.",
      narrative: "By 2030, ASEAN has matured into a functional trade bloc. Customs harmonisation cleared in 2027 and digital service tariffs were eliminated by mid-decade. US-China relations stabilised after a 2026 climbdown, allowing dual-track operations to consolidate onto shared infrastructure. AI productivity gains were widely diffused: SEA-based enterprises saw 2-4% annual TFP growth from 2027 onward. For us, this is the high road. Single regional HQ in Singapore, distributed engineering across Ho Chi Minh and Jakarta, premium consumer expansion in Bangkok. Growth runs 30% ahead of plan; margins improve 600bps.",
    },
    {
      id: "sc2", name: "Fragmented Frontier", quadrant: "BR", color: "#F97316",
      tagline: "Open markets + misaligned politics",
      summary: "Markets stay open but politics fragment. Multiple AI stacks, multiple compliance regimes. Speed and modularity beat scale.",
      narrative: "Trade flows continue but politics atomise. By 2027, three competing AI/cloud stacks (Western, Chinese, sovereign) force market-by-market decisions. Regulators in Indonesia, Vietnam, and the Philippines diverge sharply on data residency and content moderation. We respond by adopting a federated architecture: country-level pods with local stacks, shared brand and product spine. CAPEX rises 15% but speed-to-market improves; we win where local incumbents lack global capability.",
    },
    {
      id: "sc3", name: "Walled Gardens", quadrant: "TL", color: "#3B82F6",
      tagline: "Closed markets + aligned geopolitics",
      summary: "Geopolitical détente but rising protectionism. Local-for-local becomes mandatory. We trade scale for compliance.",
      narrative: "A surprising US-China climbdown in 2027 brings geopolitical calm — but the post-COVID instinct to onshore everything hardens into permanent industrial policy. SEA governments mandate local data, local IP, local employment. We restructure into autonomous country businesses with joint-venture partners. ROIC compresses but we hold share. The plan becomes operationally complex but politically resilient.",
    },
    {
      id: "sc4", name: "Bamboo Curtain", quadrant: "BL", color: "#EF4444",
      tagline: "Closed markets + fragmented politics",
      summary: "Worst case: blocs harden, decoupling accelerates. Investment thesis under threat; preserve optionality.",
      narrative: "Sino-Western relations rupture in late 2026; SEA nations are forced into alignment decisions. Capital controls reappear; tech sanctions escalate to consumer-facing services. We pull back from Indonesia and Philippines, consolidate Vietnam/Singapore, and preserve optionality through minority stakes in local champions. Revenue declines 20% but cash conversion improves; we wait for the regime to shift.",
    },
  ],
  axes: {
    x: "Geopolitical Alignment", // L: misaligned, R: aligned
    y: "Market Openness",        // T: open, B: closed -- wait re-check labels
  },
  // Quadrants used: TL Predetermined, TR Critical, BL Background, BR Wildcards
  quadrants: { TL: "Predetermined", TR: "Critical ★", BL: "Background", BR: "Wildcards" },
  matrix_dots: [
    // x,y in 0..100 percent (0 = left/top, 100 = right/bottom)
    { id: "d1", sigId: "sg1", x: 28, y: 30, label: "CO₂", color: "#EF4444", category: "Political" },
    { id: "d2", sigId: "sg2", x: 74, y: 38, impactAns: "somewhat", plausible: "both", confirmed: true, label: "AI",  color: "#F97316", category: "Technology", selected: true },
    { id: "d3", sigId: "sg4", x: 74, y: 18, impactAns: "completely", plausible: "both", confirmed: true, label: "Geo", color: "#EF4444", category: "Political" },
    { id: "d4", sigId: "sg3", x: 47, y: 36, label: "Z",   color: "#8B5CF6", category: "Social" },
    { id: "d5", sigId: "sg6", x: 33, y: 64, label: "Bio", color: "#14B8A6", category: "Ecological" },
    { id: "d6", sigId: "sg9", x: 60, y: 70, label: "FX",  color: "#10B981", category: "Economic" },
    { id: "d7", sigId: "sg5", x: 38, y: 78, label: "M+",  color: "#10B981", category: "Economic" },
    { id: "d8", sigId: "sg7", x: 50, y: 82, label: "Mob", color: "#3B82F6", category: "Technology" },
    { id: "d9", sigId: "sg8", x: 75, y: 42, label: "Tx",  color: "#EF4444", category: "Political" },
  ],
  indicators: [
    { id: "in1", name: "ASEAN customs harmonisation milestone", scenario: "Pacific Connector", status: "Watch", trend: "+", note: "Target Q3 2026" },
    { id: "in2", name: "US-China tariff schedule revisions", scenario: "Bamboo Curtain", status: "Alert", trend: "↑", note: "3 escalations YTD" },
    { id: "in3", name: "Indonesian data residency rulings", scenario: "Walled Gardens", status: "Watch", trend: "→", note: "Comment period open" },
    { id: "in4", name: "Enterprise AI capex (SEA)", scenario: "Pacific Connector", status: "On track", trend: "↑", note: "+34% YoY" },
    { id: "in5", name: "Vietnam dong volatility", scenario: "Fragmented Frontier", status: "Watch", trend: "↑", note: "12% band breached" },
    { id: "in6", name: "Cross-border cloud sanctions", scenario: "Bamboo Curtain", status: "Alert", trend: "↑", note: "2 new actions" },
  ],
  strategies: [
    { id: "st1", name: "Federated regional architecture",   robustIn: ["Pacific Connector", "Fragmented Frontier"], risk: "Low",    cost: "Medium",  notes: "Standardise core, localise edge. Resilient across alignment outcomes." },
    { id: "st2", name: "Singapore-anchored expansion",      robustIn: ["Pacific Connector", "Walled Gardens"],      risk: "Medium", cost: "High",    notes: "Strong if openness holds; capital at risk in bamboo curtain." },
    { id: "st3", name: "JV-first market entry",             robustIn: ["Walled Gardens", "Fragmented Frontier"],    risk: "Low",    cost: "Low",     notes: "Slower but politically resilient. Preserves optionality." },
    { id: "st4", name: "Hedge through minority stakes",     robustIn: ["Bamboo Curtain", "Walled Gardens"],         risk: "Medium", cost: "Low",     notes: "Optionality play. Returns lower but downside protected." },
  ],
  news: [
    { id: "n1", title: "Climate Regulation Proposal in EU expands carbon border tariffs", source: "Reuters",   time: "2h",  impact: "HIGH" },
    { id: "n2", title: "Major Tech Company AI breakthroughs lift productivity outlook",   source: "FT",         time: "5h",  impact: "MID" },
    { id: "n3", title: "Consumer Sustainability Survey shows shift in SEA preferences",   source: "Deloitte",   time: "1d",  impact: "MID" },
    { id: "n4", title: "Indonesia drafts new data localisation framework",                source: "Nikkei",     time: "1d",  impact: "HIGH" },
    { id: "n5", title: "Vietnam dong fluctuation breaches managed-float band",            source: "Bloomberg",  time: "2d",  impact: "MID" },
  ],
  recommended: [
    { title: "Analyse summaries",   body: "Surface the key tensions across your interview transcripts." },
    { title: "Identify trends",     body: "Cluster signals into emerging themes by STEEP category." },
    { title: "Explore scenarios",   body: "Plot critical uncertainties on a 2×2 matrix." },
    { title: "Generate insights",   body: "Get 1-pagers per scenario with implications." },
  ],
  chat_seed: [
    { role: "ai", text: "Welcome back. Ready to build robust scenarios?" },
    { role: "ai", text: "I've flagged 3 driving forces across your research." },
  ],
};

// Mock output of the Ask AI "Generate events from my forces" prompt (signals.find.events).
// Two opposing possible events per force: one per pole.
window.FM_EVENT_PROPOSALS = {
  sg1: [
    { title: "EU extends CBAM to downstream manufactured goods", body: "Scope widens beyond raw materials to finished products, pulling SEA assemblers into the regime.", toward: "Tariffs bite harder", likelihood: "Medium", impact: 5, date: "2027–28" },
    { title: "EU grants ASEAN a CBAM equivalence deal", body: "Regional carbon pricing is recognised as equivalent, exempting certified exporters.", toward: "Tariffs soften", likelihood: "Low", impact: 4, date: "2028" },
  ],
  sg2: [
    { title: "A top-3 SEA bank replaces its contact centre with AI agents", body: "A flagship deployment resets what boards consider the baseline for AI adoption.", toward: "Adoption accelerates", likelihood: "High", impact: 4, date: "2027" },
    { title: "Major AI liability ruling in a SEA court", body: "A court holds a deployer liable for an AI decision, chilling enterprise rollouts.", toward: "Adoption stalls", likelihood: "Low", impact: 4, date: "2028" },
  ],
  sg3: [
    { title: "Vietnam tech hubs report under-30 attrition above 30%", body: "Retention collapses as purpose-led employers outbid on culture rather than pay.", toward: "Talent war intensifies", likelihood: "Medium", impact: 3, date: "2027" },
    { title: "Regional downturn restores pay as the top hiring factor", body: "A recession flips priorities back to job security and compensation.", toward: "Expectations revert", likelihood: "Medium", impact: 3, date: "2028" },
  ],
  sg5: [
    { title: "Indonesia household consumption growth falls below 3%", body: "Middle-class expansion stalls on credit tightening and informal-sector strain.", toward: "Growth stalls", likelihood: "Low", impact: 4, date: "2027" },
    { title: "Philippines premium retail sales grow 20% year on year", body: "Evidence the premium tier is widening beyond Manila into secondary cities.", toward: "Growth accelerates", likelihood: "Medium", impact: 3, date: "2027" },
  ],
  sg6: [
    { title: "Singapore mandates physical-risk disclosure for regional assets", body: "Firms must publish flood and heat exposure for every SEA site they operate.", toward: "Costs surge", likelihood: "High", impact: 4, date: "2027" },
    { title: "Regional catastrophe-bond pool caps coastal premiums", body: "A public–private pool absorbs tail risk and stabilises insurance costs.", toward: "Costs contained", likelihood: "Low", impact: 3, date: "2028–29" },
  ],
  sg9: [
    { title: "Bank Indonesia intervenes to defend the rupiah at 17,000", body: "A disorderly slide forces direct intervention and signals a new volatility regime.", toward: "Higher volatility", likelihood: "Medium", impact: 4, date: "2027" },
    { title: "ASEAN local-currency settlement passes 25% of intra-regional trade", body: "Reduced dollar dependence dampens cross-border FX swings.", toward: "Volatility eases", likelihood: "Low", impact: 3, date: "2029" },
  ],
  sg7: [
    { title: "A super-app captures over 80% of Indonesian digital checkout", body: "Channel concentration makes platform terms the binding constraint on entry.", toward: "Channel concentrates", likelihood: "Medium", impact: 3, date: "2027" },
  ],
};
