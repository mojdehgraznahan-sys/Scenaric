// The sample project: Kettlebrook Coffee (2026-12-28, beta feedback "a complete sample project
// with every step filled in, linked from Home and onboarding; doubles as the sales demo").
//
// Hand-written and fixed, so the sample (and the demo recorded from it) looks the same every time.
// Kettlebrook Coffee is made up. No real company, person, region or news outlet is named, and every
// piece of evidence is labelled as illustrative ("Sample: …"). Dates are written as "weeks ago"
// and turned into real dates when the sample is loaded (seedProject), so Monitoring always shows a
// recent 12 weeks.
//
// Keys here (f1, e1, oh, …) are local; seedProject gives every row a fresh id.

export type SampleScenarioKey = "oh" | "ss" | "wg" | "sd";
export type Phase = "precursors" | "catalysts" | "first_order" | "second_order" | "realized";
type Steep = "Social" | "Technology" | "Economic" | "Ecological" | "Political";
type Wind = "helps" | "neutral" | "hurts";

export const SAMPLE = {
  project: {
    name: "Kettlebrook 2032",
    company: "Kettlebrook Coffee",
    industry: "Consumer Goods & Retail",
    horizon: "5-10 years",
    // Years from today: the target year is startYear + this (must be inside the horizon).
    targetOffset: 6,
    focal: "How should Kettlebrook secure its coffee supply and protect margins as climate and trade rules change over the next 5–10 years?",
    summary: "Kettlebrook roasts and sells specialty coffee through 40 cafés and a wholesale arm, buying most of its beans from two growing regions.",
  },

  answers: {
    awake: "A bad harvest or a trade fight doubling our bean costs overnight, with no second source ready",
    decision: "Whether to spread our sourcing across more growing regions, and how fast",
    owner: "The executive team, with board sign-off next spring",
    uncert: "How hard climate change hits our two main growing regions; whether coffee trade stays open; whether customers keep paying for premium",
    o1: "Did we still get most of our beans from the same two regions?",
    know: "How much more a second or third origin really costs us over five years",
    given: "Sustainability rules on sourcing keep tightening; more people brew coffee at home",
    actors: "Farmer cooperatives, importers, trade negotiators, our two largest wholesale customers",
    good: "We buy from four regions on long-term terms, prices stayed steady for our customers and margins held",
    bad: "A frost wiped out a harvest, we had no backup supply, and we raised prices just as customers traded down",
  },

  story: {
    situation:
      "Kettlebrook Coffee roasts and sells specialty coffee through 40 cafés and a wholesale arm. Most of its beans come from two growing regions, bought season by season.",
    worry: "One bad harvest or one trade dispute could double bean costs before the team can react.",
    uncertainties:
      "How hard climate change hits the regions we buy from\nWhether coffee trade stays open or fragments\nWhether customers keep paying for premium coffee",
    motion: "Sourcing rules on sustainability keep tightening, and more coffee is brewed at home every year.",
    hope: "By {Y}, Kettlebrook buys from four regions on long-term terms and its prices stay steady while others scramble.",
  },

  sources: [
    { key: "s1", name: "Sample: Interview with Kettlebrook's head of sourcing", type: "doc" as const },
    { key: "s2", name: "Sample: Coffee market outlook (illustrative)", type: "doc" as const },
    { key: "s3", name: "Sample: Supplier risk memo", type: "doc" as const },
  ],

  insights: [
    { source: "s1", category: "Ecological" as const, text: "Both main growing regions had their weakest harvest in a decade last year." },
    { source: "s1", category: "Economic" as const, text: "Bean costs are about 40% of a café cup's cost, and more for wholesale." },
    { source: "s1", category: "Political" as const, text: "Two producer countries are discussing export quotas to keep beans at home." },
    { source: "s1", category: "Social" as const, text: "Regular customers say they'd accept a small price rise, but not a big one." },
    { source: "s2", category: "Ecological" as const, text: "Land suitable for arabica could shrink sharply in today's main regions within 25 years." },
    { source: "s2", category: "Technology" as const, text: "Drought-tolerant varieties are in field trials but not yet at commercial scale." },
    { source: "s2", category: "Economic" as const, text: "Shipping costs on the main coffee routes swung by more than half in the last three years." },
    { source: "s2", category: "Social" as const, text: "At-home coffee drinking keeps growing faster than café visits." },
    { source: "s3", category: "Political" as const, text: "New deforestation-free sourcing rules require proof of origin for every lot." },
    { source: "s3", category: "Economic" as const, text: "Farm labour is getting harder to find in both main regions as younger people move to cities." },
    { source: "s3", category: "Economic" as const, text: "A second origin would raise costs about 6% in the first two years, then level off." },
    { source: "s3", category: "Social" as const, text: "Two large wholesale customers ask for full traceability from next year." },
  ],

  // Forces. impact 1–5; uncertainty Low/Medium/High.
  forces: [
    { key: "f1", category: "Ecological" as Steep, title: "Climate stress on coffee-growing regions", a: "Yields hold up", b: "Yields fall sharply", body: "How hard heat, drought and frost hit the regions Kettlebrook buys from.", impact: 5, uncertainty: "High" as const },
    { key: "f2", category: "Political" as Steep, title: "Openness of coffee trade", a: "Trade stays open", b: "Trade fragments", body: "Whether producer and importer countries keep coffee moving freely or add quotas and levies.", impact: 5, uncertainty: "High" as const },
    { key: "f3", category: "Political" as Steep, title: "Strictness of sustainable-sourcing rules", a: "Rules stay light", b: "Rules bite hard", body: "How much proof of origin and deforestation-free sourcing buyers must show.", impact: 4, uncertainty: "Low" as const },
    { key: "f4", category: "Social" as Steep, title: "Customers' willingness to pay for premium coffee", a: "Premium holds", b: "Customers trade down", body: "Whether café and retail customers keep paying more for specialty coffee as prices rise.", impact: 4, uncertainty: "Medium" as const },
    { key: "f5", category: "Technology" as Steep, title: "Take-up of climate-resilient coffee varieties", a: "Slow take-up", b: "Rapid take-up", body: "How fast drought- and disease-tolerant varieties reach farms at scale.", impact: 3, uncertainty: "High" as const },
    { key: "f6", category: "Economic" as Steep, title: "Cost of shipping and energy", a: "Costs ease", b: "Costs stay high", body: "How much it costs to move beans and run roasteries.", impact: 3, uncertainty: "Medium" as const },
    { key: "f7", category: "Social" as Steep, title: "Shift to drinking coffee at home", a: "Cafés win back visits", b: "Home brewing dominates", body: "Where people drink their coffee.", impact: 3, uncertainty: "Low" as const },
    { key: "f8", category: "Economic" as Steep, title: "Farm labour in growing regions", a: "Labour stays available", b: "Labour shortages deepen", body: "Whether farms can find enough people to pick and process coffee.", impact: 2, uncertainty: "Low" as const },
  ],

  // Matrix: x > 50 = uncertain, y < 50 = high impact (mxQuadrantOf).
  placements: [
    { force: "f1", x: 80, y: 16 },
    { force: "f2", x: 70, y: 24 },
    { force: "f3", x: 22, y: 22, plausible: "b" as const },
    { force: "f7", x: 32, y: 38, plausible: "b" as const },
    { force: "f4", x: 66, y: 60 },
    { force: "f5", x: 76, y: 72 },
    { force: "f6", x: 58, y: 66 },
    { force: "f8", x: 24, y: 78 },
  ],
  axes: { x: "f1", y: "f2", xLabel: "Climate stress on growing regions", yLabel: "Openness of coffee trade" },

  // Quadrants: x high (TR/BR) = f1 "Yields fall sharply"; y high (TL/TR) = f2 "Trade fragments".
  futures: [
    {
      key: "oh" as SampleScenarioKey,
      quadrant: "BL" as const,
      name: "Open Harvest",
      tagline: "Yields hold and trade stays open",
      color: "#10B981",
      rating: 5,
      postcard: {
        headline: "Four origins, steady prices",
        story: "Harvests held up better than feared and trade stayed open. Kettlebrook now buys from four regions on five-year terms.",
        day: "A sourcing call takes ten minutes: every origin is on track, and next season's prices are already agreed.",
        us: "Our early move to more origins paid off: we were first in line with the best cooperatives.",
      },
      narrative: {
        story: [
          "New varieties and better farming kept yields steady in most regions.",
          "Importers and producers kept tariffs low, so beans moved freely.",
          "Roasters who spread their sourcing early locked in the best long-term contracts.",
        ],
        life: [
          ["Customers", "Pay a little more for traceable coffee and stay loyal."],
          ["Suppliers", "Prefer long-term buyers who co-fund their farms."],
        ] as [string, string][],
        usUp: ["Steady margins", "Strong supplier relationships"],
        usDown: ["Competitors catch up on sourcing within a few years"],
      },
    },
    {
      key: "ss" as SampleScenarioKey,
      quadrant: "BR" as const,
      name: "Shared Scarcity",
      tagline: "Yields fall but trade stays open",
      color: "#F59E0B",
      rating: 3,
      postcard: {
        headline: "Everyone is bidding for the same beans",
        story: "Frost and drought cut harvests, but trade stayed open, so buyers worldwide competed for what was left.",
        day: "Prices move every week. The team spends more time securing lots than roasting them.",
        us: "Long-term contracts kept us supplied, but we had to raise prices twice.",
      },
      narrative: {
        story: ["A run of poor harvests pushed prices to record highs.", "Open trade meant the best lots went to the highest bidder.", "Roasters with long-term contracts kept supply; others ran short."],
        life: [
          ["Customers", "Notice higher prices and try cheaper blends."],
          ["Suppliers", "Sell to whoever pays most this season."],
        ] as [string, string][],
        usUp: ["Contracts protect supply"],
        usDown: ["Margins squeezed", "Customers trade down"],
      },
    },
    {
      key: "wg" as SampleScenarioKey,
      quadrant: "TL" as const,
      name: "Walled Gardens",
      tagline: "Yields hold but trade fragments",
      color: "#3B82F6",
      rating: 2,
      postcard: {
        headline: "Plenty of coffee, harder to buy",
        story: "Harvests were fine, but quotas and levies split the market into blocs. Where you buy decides what you pay.",
        day: "Every new lot needs a trade lawyer's sign-off.",
        us: "We could only buy from regions inside our trade bloc, so our choice shrank.",
      },
      narrative: {
        story: ["Producer countries added export quotas to build local roasting.", "Importing blocs answered with levies.", "Supply depended on politics, not harvests."],
        life: [
          ["Customers", "See fewer single-origin coffees on the menu."],
          ["Suppliers", "Sell inside their own bloc first."],
        ] as [string, string][],
        usUp: ["Local partners inside our bloc"],
        usDown: ["Fewer origins to choose from", "Higher paperwork costs"],
      },
    },
    {
      key: "sd" as SampleScenarioKey,
      quadrant: "TR" as const,
      name: "Scarce and Divided",
      tagline: "Yields fall and trade fragments",
      color: "#EF4444",
      rating: 1,
      postcard: {
        headline: "Coffee became a luxury again",
        story: "Bad harvests met closed borders. Specialty coffee is scarce, expensive and hard to move.",
        day: "We cut the menu to three coffees and closed six cafés.",
        us: "Without a second origin we had nothing to fall back on.",
      },
      narrative: {
        story: ["Harvests failed in several regions in a row.", "Countries held back exports to protect their own supply.", "Prices doubled and stayed there."],
        life: [
          ["Customers", "Drink less specialty coffee and more instant."],
          ["Suppliers", "Can barely cover their own markets."],
        ] as [string, string][],
        usUp: ["A value range keeps some customers"],
        usDown: ["Supply shortages", "Café closures"],
      },
    },
  ],

  // Events. level: 0 Ruled out, 1 Low, 2 Medium, 3 High, 4 Occurred.
  // history: [weeksAgo, level, cite, source] — the first row is the starting estimate.
  events: [
    { key: "e1", title: "Frost damages a major arabica harvest", desc: "A cold snap hits one of the main growing regions during flowering.", force: "f1", side: "b" as const, status: "possible" as const, likelihood: "High" as const, impact: 5, supports: ["ss", "sd"], phase: "catalysts" as Phase,
      history: [[13, 1], [5, 2, "Seasonal forecasts raised the odds of a cold snap in key growing areas.", "Sample: Coffee market bulletin"], [2, 3, "Growers report early frost damage on higher farms.", "Sample: Regional growers' newsletter"]] },
    { key: "e2", title: "Arabica prices stay above $4/lb for a full quarter", desc: "Wholesale bean prices hold at a level that squeezes every roaster.", force: "f1", side: "b" as const, status: "possible" as const, likelihood: "High" as const, impact: 4, supports: ["ss", "sd"], phase: "first_order" as Phase,
      history: [[13, 2], [3, 3, "Futures prices have held above the threshold for nine weeks.", "Sample: Coffee market bulletin"]] },
    { key: "e3", title: "A drought-tolerant variety reaches commercial scale", desc: "Enough farms plant a resilient variety to change regional yields.", force: "f5", side: "b" as const, status: "possible" as const, likelihood: "Low" as const, impact: 4, supports: ["oh", "wg"], phase: "precursors" as Phase,
      history: [[13, 2], [4, 1, "A large field trial was paused after disappointing yields.", "Sample: Agronomy research digest"]] },
    { key: "e4", title: "A main growing region reports a record harvest", desc: "Good weather and new planting lift output in one of Kettlebrook's regions.", force: "f1", side: "a" as const, status: "possible" as const, likelihood: "Low" as const, impact: 4, supports: ["oh", "wg"], phase: "first_order" as Phase,
      history: [[13, 2], [6, 1, "Early crop estimates came in below last year.", "Sample: Regional growers' newsletter"]] },
    { key: "e5", title: "A large importing bloc cuts coffee tariffs", desc: "Lower tariffs make it cheaper to buy from more origins.", force: "f2", side: "a" as const, status: "possible" as const, likelihood: "High" as const, impact: 4, supports: ["oh", "ss"], phase: "catalysts" as Phase,
      history: [[13, 2], [7, 3, "Trade ministers agreed a draft deal that lowers tariffs on green coffee.", "Sample: Trade policy brief"]] },
    { key: "e6", title: "Producer countries add export quotas", desc: "Quotas keep more beans at home to build local roasting.", force: "f2", side: "b" as const, status: "possible" as const, likelihood: "Low" as const, impact: 4, supports: ["wg", "sd"], phase: "catalysts" as Phase,
      history: [[13, 1]] },
    { key: "e7", title: "Deforestation-free sourcing rules take full effect", desc: "Every lot needs proof it didn't come from cleared forest.", force: "f3", side: "b" as const, status: "observed" as const, likelihood: null, impact: 3, supports: ["oh", "ss"], phase: "realized" as Phase, occurredWeeksAgo: 8,
      history: [[13, 3], [8, 4, "The sourcing rules came into force this month.", "Sample: Trade policy brief"]] },
    { key: "e8", title: "Shipping rates double on the main coffee routes", desc: "Higher freight costs eat into roasting margins.", force: "f6", side: "b" as const, status: "possible" as const, likelihood: "High" as const, impact: 3, supports: ["wg", "sd"], phase: "first_order" as Phase,
      history: [[13, 2], [3, 3, "Container rates on key routes rose for the sixth week running.", "Sample: Freight market update"]] },
    { key: "e9", title: "Supermarket coffee prices rise 20% in a year", desc: "Shoppers see the jump on the shelf.", force: "f4", side: "b" as const, status: "possible" as const, likelihood: "High" as const, impact: 3, supports: ["ss", "sd"], phase: "second_order" as Phase,
      history: [[13, 2], [6, 3, "Retail coffee prices are up 14% so far this year.", "Sample: Retail price tracker"]] },
    { key: "e10", title: "Specialty coffee sales keep growing despite higher prices", desc: "Customers keep paying for quality.", force: "f4", side: "a" as const, status: "possible" as const, likelihood: "Medium" as const, impact: 3, supports: ["oh", "ss"], phase: "second_order" as Phase,
      history: [[13, 2]] },
    { key: "e11", title: "A farm labour programme launches in a growing region", desc: "Training and better pay keep more people working on farms.", force: "f8", side: "a" as const, status: "possible" as const, likelihood: "Medium" as const, impact: 2, supports: ["oh"], phase: "precursors" as Phase,
      history: [[13, 2]] },
    { key: "e12", title: "A trade dispute adds a 25% levy on roasted coffee", desc: "A levy that would hit Kettlebrook's wholesale exports.", force: "f2", side: "b" as const, status: "possible" as const, likelihood: "Low" as const, impact: 4, supports: ["wg", "sd"], phase: "catalysts" as Phase,
      history: [[13, 1], [4, 0, "Both sides settled the dispute; the levy is off the table.", "Sample: Trade policy brief"]] },
    { key: "e13", title: "Roasters form a shared climate-resilience fund", desc: "Roasters co-fund resilient varieties with farmer cooperatives.", force: "f5", side: "b" as const, status: "possible" as const, likelihood: "Medium" as const, impact: 3, supports: ["oh", "ss"], phase: "precursors" as Phase,
      history: [[13, 1], [2, 2, "Six roasters announced talks on a joint fund.", "Sample: Industry association update"]] },
    { key: "e14", title: "Home espresso machine sales hit a new high", desc: "More people make café-style coffee at home.", force: "f7", side: "b" as const, status: "observed" as const, likelihood: null, impact: 2, supports: ["oh", "ss"], phase: "realized" as Phase, occurredWeeksAgo: 10,
      history: [[13, 4]] },
    { key: "w1", title: "A new coffee leaf disease spreads across continents", desc: "A fast-spreading disease that current varieties can't resist.", force: "f1", side: "b" as const, status: "possible" as const, likelihood: "Low" as const, impact: 5, wildcard: true, supports: ["sd"], phase: "catalysts" as Phase,
      history: [[13, 1]] },
    { key: "w2", title: "Lab-grown coffee reaches price parity with arabica", desc: "Coffee grown without farms becomes as cheap as the real thing.", force: "f4", side: "b" as const, status: "possible" as const, likelihood: "Low" as const, impact: 4, wildcard: true },
    // Not tied to a force yet: shows the Signals inbox.
    { key: "i1", title: "A large café chain announces it will roast in-house", desc: "One of the bigger wholesale buyers plans its own roastery.", status: "possible" as const, likelihood: "Medium" as const, impact: 3, category: "Economic" as Steep },
    { key: "i2", title: "Carbon labels become mandatory on food packaging", desc: "Every pack would show its carbon footprint.", status: "possible" as const, likelihood: "Medium" as const, impact: 2, category: "Political" as Steep },
  ] as SampleEvent[],

  // What the team can do about events leading to the target (Open Harvest).
  levers: [
    { event: "e13", lever: "shape" as const },
    { event: "e11", lever: "shape" as const },
    { event: "e5", lever: "influence" as const },
    { event: "e3", lever: "influence" as const },
    { event: "e10", lever: "influence" as const },
    { event: "e4", lever: "watch" as const },
    { event: "e7", lever: "watch" as const },
    { event: "e14", lever: "watch" as const },
  ],

  // Storyline chains: four or five steps from today to the target year, per future.
  // year: years after today (0 = this year). links: indexes into the same chain.
  chains: {
    oh: [
      { year: 0, title: "Roasters start co-funding resilient varieties", why: "Buyers want supply they can count on.", forces: ["Take-up of climate-resilient coffee varieties"], indicator: "Number of roasters in a shared fund", threshold: "Five or more roasters", influence: "high" as const, likelihood: 3, impact: 3 },
      { year: 1, title: "A major tariff cut on green coffee", why: "Importing countries want lower prices for shoppers.", forces: ["Openness of coffee trade"], indicator: "Tariff on green coffee", threshold: "Cut by half", influence: "some" as const, likelihood: 4, impact: 4 },
      { year: 3, title: "Resilient varieties cover a fifth of farms", why: "Early trials prove out.", forces: ["Take-up of climate-resilient coffee varieties"], indicator: "Share of farms planted", threshold: "20%", influence: "some" as const, likelihood: 3, impact: 4 },
      { year: 5, title: "Yields stabilise across main regions", why: "New varieties offset the hotter climate.", forces: ["Climate stress on coffee-growing regions"], indicator: "Regional yield trend", threshold: "Flat for three years", influence: "none" as const, likelihood: 3, impact: 5 },
    ],
    ss: [
      { year: 0, title: "Back-to-back poor harvests", why: "Heat and frost hit flowering in two seasons.", forces: ["Climate stress on coffee-growing regions"], indicator: "Harvest estimates", threshold: "Down 15% two years running", influence: "none" as const, likelihood: 4, impact: 5 },
      { year: 1, title: "Prices hit record highs", why: "Open markets let every buyer bid.", forces: ["Climate stress on coffee-growing regions"], indicator: "Arabica price", threshold: "Above $5/lb", influence: "none" as const, likelihood: 3, impact: 4 },
      { year: 3, title: "Roasters race to sign long-term contracts", why: "Spot buying becomes too risky.", forces: ["Openness of coffee trade"], indicator: "Share of beans bought on contract", threshold: "Over 60%", influence: "high" as const, likelihood: 3, impact: 4 },
      { year: 5, title: "Customers trade down to cheaper blends", why: "Shelf prices keep climbing.", forces: ["Customers' willingness to pay for premium coffee"], indicator: "Premium share of sales", threshold: "Falls below 30%", influence: "some" as const, likelihood: 3, impact: 4 },
    ],
    wg: [
      { year: 0, title: "Producer countries debate export quotas", why: "They want more roasting jobs at home.", forces: ["Openness of coffee trade"], indicator: "Quota proposals tabled", threshold: "Two or more countries", influence: "none" as const, likelihood: 2, impact: 4 },
      { year: 2, title: "First export quotas take effect", why: "Local roasting industries win the argument.", forces: ["Openness of coffee trade"], indicator: "Quotas in force", threshold: "One major producer", influence: "none" as const, likelihood: 2, impact: 4 },
      { year: 3, title: "Importing blocs answer with levies", why: "Retaliation spreads.", forces: ["Openness of coffee trade"], indicator: "Levies on coffee", threshold: "Any new levy", influence: "some" as const, likelihood: 2, impact: 4 },
      { year: 5, title: "Coffee trade splits into blocs", why: "Each bloc buys from its own partners first.", forces: ["Openness of coffee trade"], indicator: "Share of trade inside blocs", threshold: "Over half", influence: "none" as const, likelihood: 2, impact: 5 },
    ],
    sd: [
      { year: 0, title: "A leaf disease takes hold in one region", why: "Warmer, wetter seasons help it spread.", forces: ["Climate stress on coffee-growing regions"], indicator: "Area affected", threshold: "10% of farms", influence: "none" as const, likelihood: 2, impact: 5 },
      { year: 1, title: "Harvests fail in several regions", why: "Disease and drought arrive together.", forces: ["Climate stress on coffee-growing regions"], indicator: "Global output", threshold: "Down 20%", influence: "none" as const, likelihood: 2, impact: 5 },
      { year: 2, title: "Countries hold back exports", why: "Governments protect their own supply.", forces: ["Openness of coffee trade"], indicator: "Export bans or quotas", threshold: "Three countries", influence: "none" as const, likelihood: 2, impact: 5 },
      { year: 4, title: "Specialty coffee becomes a luxury", why: "Prices double and stay there.", forces: ["Customers' willingness to pay for premium coffee"], indicator: "Café cup price", threshold: "Up 50%", influence: "some" as const, likelihood: 2, impact: 4 },
    ],
  } as Record<SampleScenarioKey, SampleChainStep[]>,

  options: [
    { key: "o1", name: "Spread sourcing across four growing regions", notes: "Sign supply agreements in two more regions over three years.", risk: "Medium" as const, cost: "Medium" as const, primary: true,
      robust: { oh: true, ss: true, wg: false, sd: true }, why: { oh: "More origins, better terms.", ss: "Backup supply when one region fails.", wg: "Quotas limit which new regions we can buy from.", sd: "Something to fall back on when harvests fail." } },
    { key: "o2", name: "Co-fund resilient varieties with farmer cooperatives", notes: "Ten-year contracts that pay for new planting.", risk: "Medium" as const, cost: "High" as const, primary: false,
      robust: { oh: true, ss: false, wg: true, sd: false }, why: { oh: "Locks in the best partners early.", ss: "Too slow to help when prices spike.", wg: "Works with partners inside our bloc.", sd: "Disease outpaces new varieties." } },
    { key: "o3", name: "Launch a value blend to protect margins", notes: "A lower-priced blend using more robust beans.", risk: "Low" as const, cost: "Low" as const, primary: false,
      robust: { oh: false, ss: false, wg: true, sd: true }, why: { oh: "Dilutes the premium brand when it isn't needed.", ss: "Customers still want premium here.", wg: "Uses beans we can still buy.", sd: "Keeps customers who can't afford specialty." } },
  ],

  // Route to the target (Open Harvest).
  route: [
    { lane: "noregret" as const, horizon: "now" as const, title: "Sign supply agreements in a second growing region", link: { kind: "option" as const, key: "o1" } },
    { lane: "shaping" as const, horizon: "2027" as const, title: "Co-fund drought-tolerant variety trials with two cooperatives", link: { kind: "event" as const, key: "e3" } },
    { lane: "shaping" as const, horizon: "2027" as const, title: "Join the importers' coalition pushing for lower tariffs", link: { kind: "event" as const, key: "e5" } },
    { lane: "hedge" as const, horizon: "2028" as const, title: "Have a value blend ready to launch if prices spike", link: { kind: "option" as const, key: "o3" } },
  ],

  initiatives: [
    { kind: "shape" as const, title: "Variety trial partnership", why: "Resilient varieties are the surest way to keep yields up in our regions.", early_sign: "Trial farms beat local yields two seasons running", stop_if: "Two failed seasons in a row", owner: "Head of sourcing", cost: "Medium", time_label: "3 years",
      wind: { oh: "helps", ss: "helps", wg: "neutral", sd: "neutral" } as Record<SampleScenarioKey, Wind>, evidence: [{ source: "Sample: Coffee market outlook (illustrative)", cite: "Drought-tolerant varieties are in field trials but not yet at commercial scale." }], target: { event: "e3", control: "shape" as const } },
    { kind: "influence" as const, title: "Importers' trade coalition", why: "Lower tariffs make a wider sourcing base affordable.", early_sign: "A draft tariff deal is tabled", stop_if: "Talks collapse for a year", owner: "CEO", cost: "Low", time_label: "1–2 years",
      wind: { oh: "helps", ss: "helps", wg: "hurts", sd: "neutral" } as Record<SampleScenarioKey, Wind>, evidence: [{ source: "Sample: Interview with Kettlebrook's head of sourcing", cite: "Two producer countries are discussing export quotas to keep beans at home." }], target: { event: "e5", control: "influence" as const } },
    { kind: "hedge" as const, title: "Price-spike playbook", why: "If frost hits, we need a plan ready, not a scramble.", early_sign: "Frost damage reported in a main region", stop_if: "Prices fall back for a full season", owner: "CFO", cost: "Low", time_label: "6 months",
      wind: { oh: "neutral", ss: "helps", wg: "neutral", sd: "helps" } as Record<SampleScenarioKey, Wind>, evidence: [{ source: "Sample: Supplier risk memo", cite: "A second origin would raise costs about 6% in the first two years, then level off." }], target: { event: "e1", control: "watch" as const } },
  ],

  // Decisions waiting (Strategy › Decisions, the executive briefing).
  actions: [
    { urgency: "urgent" as const, audience: "ceo" as const, trigger: "target_catalyst_weakening" as const, event: "e3",
      title: "Variety trials slowed: decide whether to back them anyway",
      body: "A large trial of a drought-tolerant variety was paused, so a key step toward Open Harvest looks less likely. Decide whether to co-fund trials with our own cooperatives instead of waiting." },
    { urgency: "high" as const, audience: "ceo" as const, trigger: "blocker_rising" as const, event: "e1",
      title: "Frost risk is rising for next season's harvest",
      body: "Growers report early frost damage, which pulls toward Shared Scarcity. Check the price-spike playbook is ready and confirm second-region supply." },
  ],

  choices: [
    { title: "Which regions to buy from", detail: "Two, three or four regions" },
    { title: "How to price through a spike", detail: "Absorb it, pass it on, or blend" },
    { title: "Whether to own any farms", detail: "Contract, co-invest or own" },
  ],
};

export interface SampleEvent {
  key: string;
  title: string;
  desc: string;
  force?: string;
  side?: "a" | "b";
  status: "observed" | "possible";
  likelihood: "Low" | "Medium" | "High" | null;
  impact: number;
  wildcard?: boolean;
  category?: Steep;
  supports?: SampleScenarioKey[];
  phase?: Phase;
  occurredWeeksAgo?: number;
  history?: ([number, number] | [number, number, string, string])[];
}

export interface SampleChainStep {
  year: number;
  title: string;
  why: string;
  forces: string[];
  indicator: string;
  threshold: string;
  influence: "high" | "some" | "none";
  likelihood: number;
  impact: number;
}
