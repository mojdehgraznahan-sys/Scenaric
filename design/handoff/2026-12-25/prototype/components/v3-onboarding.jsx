// Scenaric v3 — onboarding.
// 1. Project: name → time horizon → company → industry (required, no default).
// 2. A four-part guided story (method notes for developers only; never shown to users): what keeps you awake → what you're unsure about over your horizon
//    (with his oracle question) → what's already in motion → two endings.
// 3. The AI turns the answers into a narrative of the uncertainties and the focal question. The user edits it (autosaved),
//    can regenerate it with AI, and can ask the AI to research the industry. Then the AI builds the four futures.
const V3_KEY = "fm.v3";
function v3Init() { return { iv: {}, projectName: "", company: "", industry: "", horizon: "5-10 years", futuresReady: false, plaus: {}, notes: {}, redrawn: {}, axisAlt: null, dest: null, markers: null, narrative: null, narrativeSavedAt: null, research: null }; }
function useV3() {
  const [raw, setRaw] = window.FM.usePersistentState(V3_KEY, v3Init());
  const v = { ...v3Init(), ...raw };
  const set = (p) => setRaw(prev => ({ ...v3Init(), ...prev, ...(typeof p === "function" ? p({ ...v3Init(), ...prev }) : p) }));
  return [v, set];
}

const V3_INDUSTRIES = ["Energy & Utilities", "Technology", "Financial Services", "Healthcare & Life Sciences", "Consumer Goods & Retail", "Manufacturing & Industrials", "Transport & Logistics", "Public Sector", "Other"];
const V3_HORIZONS = [["1-2 years", "1–2 years", "Tactical"], ["3-5 years", "3–5 years", "A planning cycle"], ["5-10 years", "5–10 years", "The long view · recommended"], ["10+ years", "10+ years", "Transformational"]];
const v3HLabel = (h) => (V3_HORIZONS.find(x => x[0] === h) || [0, h])[1];
function v3Years(h) {
  const S = new Date().getFullYear(), [lo, hi] = BC.horizonRange(h);
  return { S, end: S + hi, span: lo === hi ? String(S + hi) : (S + lo) + "–" + (S + hi) };
}

const V3_EX = {
  projectName: "APAC Expansion 2030", company: "Helios Grid", industry: "Energy & Utilities",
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

// The story. {h} = the horizon the user picked, {end} = the last year of it.
const V3_CHAPTERS = [
  { id: "awake", title: "What keeps you awake at night", feeds: "Your focal issue",
    intro: "Good plans start with what worries you most, so let's start there.",
    qs: [
      { id: "awake", q: "What keeps you awake at night about the business?", ph: "e.g. putting capital into the wrong market and not getting it back", big: true },
      { id: "decision", q: "Which decision does that worry keep coming back to?", ph: "e.g. whether and how to enter Southeast Asia", big: true },
      { id: "owner", q: "Who will make that call, and by when?", ph: "e.g. the executive team, board sign-off by Q2", opt: true },
    ] },
  { id: "unsure", title: "Looking out to {end}", feeds: "The uncertainties the AI ranks for your scenario axes",
    intro: "Now picture the next {h}. Some things you can see coming; others you can't.",
    qs: [
      { id: "uncert", q: "Over the next {h}, what are you most unsure about?", ph: "e.g. whether markets stay open; how fast customers adopt", big: true },
      { id: "o1", q: "If you could ask someone from {end} one question about how things turned out, what would you ask?", ph: "e.g. did the region stay open to foreign suppliers?", big: true },
      { id: "know", q: "What would you need to know today to make this decision with confidence?", ph: "e.g. which markets will let us own our operations", opt: true },
    ] },
  { id: "motion", title: "What's already in motion", feeds: "Predetermined elements and the people you depend on",
    intro: "Not everything is open. Some things are already on their way, whatever else happens.",
    qs: [
      { id: "given", q: "What do you feel sure will happen over the next {h}, whatever else changes?", ph: "e.g. demand keeps rising; the population ages", big: true },
      { id: "actors", q: "Who could change your plans but isn't under your control?", ph: "e.g. key customers, a regulator, a supplier, a competitor", big: true, opt: true },
    ] },
  { id: "endings", title: "Two endings", feeds: "Your destination, and a check that the four futures cover both",
    intro: "Last step. Imagine it's {end} and you're looking back at how it went.",
    qs: [
      { id: "good", q: "It went as well as it realistically could. What happened?", ph: "e.g. we're a top-3 supplier with local partners in two countries", big: true },
      { id: "bad", q: "It went badly. What happened?", ph: "e.g. we built plants early, rules tightened, we sold at a loss", big: true },
    ] },
];
const v3Fill = (s, ctx) => String(s).replace(/\{h\}/g, ctx.h).replace(/\{end\}/g, ctx.end);

function v3Focals(iv, h) {
  let who = ((iv.owner || "").split(/,|—|\bby\b|\bwith\b/i)[0] || "").trim() || "we";
  if (/^the /i.test(who)) who = "the " + who.slice(4);
  const dec = (iv.decision || "how to grow").trim().replace(/[.?]+$/, "");
  const d = dec.charAt(0).toLowerCase() + dec.slice(1);
  const tail = d.replace(/^(whether and how|whether or not|whether|how) to\s+/i, "");
  return [
    `How should ${who} decide ${d} over the next ${h}?`,
    `Over the next ${h}, what would have to be true for ${who} to ${tail}, and what should make it hold back?`,
    `How can ${who} ${tail} in a way that still works however the next ${h} turn out?`,
  ];
}
const v3Clean = (s) => String(s || "").trim().replace(/[.\s]+$/, "");
const v3Lc = (s) => { s = v3Clean(s); return s.charAt(0).toLowerCase() + s.slice(1); };

// Offline draft, used when the AI can't be reached from this page.
function v3TemplateNarrative(v3, research) {
  const iv = v3.iv || {}, h = v3HLabel(v3.horizon), { end } = v3Years(v3.horizon), co = v3.company || "Your company";
  const list = v3Clean(iv.uncert).split(/;|\n|\. /).map(v3Clean).filter(Boolean);
  const unc = [...list.map(x => x.charAt(0).toUpperCase() + x.slice(1)), iv.o1 && `The question you'd put to someone from ${end}: "${v3Clean(iv.o1).replace(/\?$/, "")}?"`, iv.know && `What you'd need to know today: ${v3Lc(iv.know)}.`].filter(Boolean);
  const rs = (research && research.items || []).slice(0, 2).map(r => r.text).join(" ");
  return {
    situation: `${co} works in ${(v3.industry || "its industry").toLowerCase()} and is looking ${h} ahead. The decision on the table: ${v3Lc(iv.decision)}.${iv.owner ? " The call sits with " + v3Lc(iv.owner) + "." : ""}${rs ? " Early research: " + rs : ""}`,
    worry: `What keeps the team up at night is ${v3Lc(iv.awake)}. The ending everyone wants to avoid: ${v3Lc(iv.bad)}.`,
    uncertainties: unc.join("\n"),
    motion: `${iv.given ? v3Clean(iv.given) + "." : ""}${iv.actors ? " Outside your control: " + v3Lc(iv.actors) + "." : ""}`.trim(),
    hope: iv.good ? `By ${end}, ${v3Lc(iv.good)}.` : "",
    focal: v3Focals(iv, h)[0],
  };
}

async function v3Ask(prompt) {
  if (!window.claude || !window.claude.complete) throw new Error("no AI");
  const t = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 120000));
  return Promise.race([window.claude.complete(prompt), t]);
}
async function v3AiNarrative(v3, research, instruction) {
  const iv = v3.iv || {}, h = v3HLabel(v3.horizon), { end } = v3Years(v3.horizon);
  const prompt = `You are a scenario planner using Peter Schwartz's method. From this interview, write a short, plain-English narrative of the uncertainties this team faces and the focal question for their scenarios. No hype, no jargon, second person ("you").
Company: ${v3.company || "the company"} (${v3.industry}). Horizon: next ${h} (to ${end}).
What keeps them awake: ${iv.awake}
Decision: ${iv.decision}. Owner: ${iv.owner || "not given"}
Most unsure about: ${iv.uncert}
Question for someone from ${end}: ${iv.o1}
Need to know: ${iv.know || "not given"}
Sure to happen: ${iv.given}
Outside their control: ${iv.actors || "not given"}
Best ending: ${iv.good}
Worst ending: ${iv.bad}
${research && research.items ? "Industry research: " + research.items.map(r => r.text).join(" ") : ""}
${instruction ? "The user asked: " + instruction : ""}
Return ONLY JSON: {"situation":"2-3 sentences","worry":"1-2 sentences","uncertainties":"3-5 lines separated by \\n, each one uncertainty","motion":"1-2 sentences on what is already in motion","hope":"1 sentence on the ending they want","focal":"one focal question, starting with How or What, naming the horizon"}`;
  const txt = await v3Ask(prompt);
  const j = JSON.parse(String(txt).match(/\{[\s\S]*\}/)[0]);
  const keys = ["situation", "worry", "uncertainties", "motion", "hope", "focal"];
  if (!keys.every(k => typeof j[k] === "string")) throw new Error("bad shape");
  return Object.fromEntries(keys.map(k => [k, j[k]]));
}
function v3TemplateResearch(industry) {
  if (/energy/i.test(industry)) return V3.RESEARCH;
  const i = industry.toLowerCase();
  return [
    { cat: "Competitors", text: `Two mid-size ${i} players expanded into adjacent markets in the last two quarters.` },
    { cat: "Regulation", text: `Regulators are consulting on new ${i} rules that could take effect within your horizon.` },
    { cat: "Market", text: `Demand growth in ${i} is slowing in mature markets and speeding up in emerging ones.` },
    { cat: "Technology", text: `AI and automation are changing cost structures across ${i}.` },
    { cat: "Macro", text: "Currency and interest-rate swings remain higher than in the last planning cycle." },
  ];
}
async function v3AiResearch(v3) {
  const prompt = `List 5 recent, concrete developments relevant to a ${v3.industry} company (${v3.company || "unnamed"}) deciding: ${(v3.iv || {}).decision || "its strategy"}. Cover competitors, regulation, market, technology and macro. Return ONLY a JSON array of {"cat":"one word","text":"one sentence"}.`;
  const arr = JSON.parse(String(await v3Ask(prompt)).match(/\[[\s\S]*\]/)[0]);
  return arr.slice(0, 6).map(x => ({ cat: String(x.cat || "Finding"), text: String(x.text || "") })).filter(x => x.text);
}

function V3Bubble({ from, children }) {
  const ai = from === "ai";
  return (
    <div style={{ display: "flex", justifyContent: ai ? "flex-start" : "flex-end" }}>
      <div style={{ maxWidth: "90%", padding: "10px 14px", borderRadius: 14, fontSize: 13.5, lineHeight: 1.55, background: ai ? "#FFF7ED" : "#1E1B2E", color: ai ? "#7C2D12" : "#fff", border: ai ? "1px solid #FED7AA" : "none" }}>{children}</div>
    </div>
  );
}

function V3AutoText({ label, value, onChange, rows, big, hint }) {
  const ref = React.useRef(null);
  React.useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; } }, [value]);
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: ".06em", color: big ? "#C2410C" : "#4B5563" }}>{label}</span>
      <textarea ref={ref} rows={rows || 2} value={value} onChange={e => onChange(e.target.value)} style={{ resize: "none", overflow: "hidden", border: "1px solid " + (big ? "#FED7AA" : "transparent"), background: big ? "#FFF7ED" : "transparent", borderRadius: 10, padding: big ? "10px 12px" : "6px 8px", margin: big ? 0 : "0 -8px", fontFamily: "inherit", fontSize: big ? 16 : 14, fontWeight: big ? 600 : 400, lineHeight: 1.6, color: "#1E1B2E", outline: "none" }}
        onFocus={e => { e.target.style.borderColor = "#F97316"; e.target.style.background = "#fff"; }} onBlur={e => { e.target.style.borderColor = big ? "#FED7AA" : "transparent"; e.target.style.background = big ? "#FFF7ED" : "transparent"; }}></textarea>
      {hint}
    </label>
  );
}

function V3Research({ v3, setV3, inline }) {
  const [busy, setBusy] = React.useState(false);
  const r = v3.research;
  const run = async () => {
    setBusy(true);
    let items, offline = false;
    try { items = await v3AiResearch(v3); if (!items.length) throw new Error("empty"); }
    catch (e) { items = v3TemplateResearch(v3.industry); offline = true; await new Promise(ok => setTimeout(ok, 1200)); }
    setV3({ research: { industry: v3.industry, items, offline, at: Date.now() } });
    setBusy(false);
  };
  return (
    <aside aria-label="Industry research" style={{ background: "#FAFAF9", border: "1px solid #E5E7EB", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 10, position: inline ? "static" : "sticky", top: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Icons.Sparkle size={12} stroke="#C2410C"/><span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "#4B5563", letterSpacing: ".06em" }}>INDUSTRY RESEARCH</span></div>
      {!v3.industry ? <span style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.5 }}>Choose your industry and the AI can research competitors, regulation, markets and news for you.</span> : <>
        <span style={{ fontSize: 12.5, color: "#4B5563", lineHeight: 1.5 }}>{r ? "Findings go into your Knowledge Base and feed the narrative." : `Ask the AI to scan ${v3.industry.toLowerCase()} for competitor moves, regulation, market shifts and news.`}</span>
        <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={run}>{busy ? "Researching…" : r ? "Research again" : "Research " + v3.industry + " with AI"}</button>
        {busy && <span role="status" style={{ fontSize: 12, color: "#C2410C", lineHeight: 1.45 }}>Scanning sources… If you're asked whether this page may use Claude, choose Allow.</span>}
        {r && !busy && <>
          <span style={{ fontSize: 11.5, color: "#6B7280" }}>{r.items.length} findings · {r.industry}{r.offline ? " · sample findings (AI unavailable here)" : ""}</span>
          {r.items.map(x => (
            <div key={x.text} style={{ borderTop: "1px solid #EEE", paddingTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 600 }}>{x.cat}</div>
              <div style={{ fontSize: 12, color: "#4B5563", lineHeight: 1.45 }}>{x.text}</div>
            </div>
          ))}
        </>}
      </>}
    </aside>
  );
}

function V3Narrative({ v3, setV3, onBuild }) {
  const [draft, setDraft] = React.useState(v3.narrative);
  const [saving, setSaving] = React.useState(false);
  const [busy, setBusy] = React.useState(!v3.narrative);
  const [note, setNote] = React.useState("");
  const [ask, setAsk] = React.useState("");
  const [prev, setPrev] = React.useState(null);
  const [confirm, setConfirm] = React.useState(false);
  const fromAI = React.useRef(false);
  const generate = async (instruction) => {
    setBusy(true); setNote(""); setConfirm(false);
    let n, offline = false;
    try { n = await v3AiNarrative(v3, v3.research, instruction); }
    catch (e) { n = v3TemplateNarrative(v3, v3.research); offline = true; await new Promise(ok => setTimeout(ok, 1400)); }
    if (draft) setPrev(draft);
    fromAI.current = true;
    setDraft(n); setV3({ narrative: n, narrativeSavedAt: Date.now(), narrativeEdited: false });
    setNote(offline ? (instruction ? "The AI isn't reachable from this page, so this is a fresh draft from your answers; your instruction wasn't applied." : "The AI isn't reachable from this page, so this draft was written from your answers.") : "");
    setAsk(""); setBusy(false);
  };
  React.useEffect(() => { if (!v3.narrative) generate(); }, []);
  // Autosave: every edit is saved shortly after the user stops typing.
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current || !draft || fromAI.current) { first.current = false; fromAI.current = false; return; }
    setSaving(true);
    const t = setTimeout(() => { setV3({ narrative: draft, narrativeSavedAt: Date.now(), narrativeEdited: true }); setSaving(false); }, 700);
    return () => clearTimeout(t);
  }, [draft]);
  const edit = (k) => (val) => setDraft(d => ({ ...d, [k]: val }));
  const h = v3HLabel(v3.horizon);
  const saved = v3.narrativeSavedAt ? new Date(v3.narrativeSavedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  if (busy || !draft) return (
    <V3Bubble from="ai"><span role="status" className="pulse" style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "#C2410C" }}>Writing your narrative from your answers{v3.research ? " and the industry research" : ""}…</span><span style={{ display: "block", fontSize: 12, color: "#9A3412", marginTop: 6 }}>If your browser asks whether this page may use Claude, choose Allow.</span></V3Bubble>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {onBuild && <V3Bubble from="ai">Here's the story your answers tell: the uncertainties you face and the question your scenarios should answer. It's yours to edit; changes save as you type.</V3Bubble>}
      <div style={{ border: "1px solid #E5E7EB", borderRadius: 14, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 14, background: "#fff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Your situation, in a story</span>
          <span role="status" style={{ fontSize: 12, color: saving ? "#92400E" : "#047857" }}>{saving ? "Saving…" : "✓ Saved" + (saved ? " · " + saved : "")}</span>
        </div>
        <V3AutoText label="WHERE YOU STAND" value={draft.situation} onChange={edit("situation")}></V3AutoText>
        <V3AutoText label="WHAT KEEPS YOU UP AT NIGHT" value={draft.worry} onChange={edit("worry")}></V3AutoText>
        <V3AutoText label={"WHAT YOU CAN'T YET KNOW · ONE PER LINE"} value={draft.uncertainties} onChange={edit("uncertainties")} rows={4}></V3AutoText>
        <V3AutoText label="WHAT'S ALREADY IN MOTION" value={draft.motion} onChange={edit("motion")}></V3AutoText>
        {draft.hope !== undefined && <V3AutoText label="THE ENDING YOU'RE AIMING FOR" value={draft.hope} onChange={edit("hope")}></V3AutoText>}
        <V3AutoText big label="YOUR FOCAL QUESTION" value={draft.focal} onChange={edit("focal")}
          hint={<span style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5, color: "#6B7280" }}>Other framings:{v3Focals(v3.iv || {}, h).filter(f => f !== draft.focal).slice(0, 2).map(f => <button key={f} type="button" className="btn btn-ghost btn-sm" style={{ whiteSpace: "normal", textAlign: "left", lineHeight: 1.35, fontSize: 11.5 }} onClick={() => edit("focal")(f)}>{f}</button>)}</span>}></V3AutoText>
      </div>
      <div style={{ border: "1px solid #E5E7EB", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 8, background: "#FAFAF9" }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Regenerate with AI</span>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "#6B7280" }}>Optional: tell the AI what to change
          <input className="input" value={ask} onChange={e => setAsk(e.target.value)} placeholder="e.g. focus more on supply-chain risk; make the focal question shorter"></input>
        </label>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {!confirm ? <button className="btn btn-ghost btn-sm" onClick={() => v3.narrativeEdited ? setConfirm(true) : generate(ask.trim())}><Icons.Sparkle size={12}/> Regenerate narrative</button>
            : <><span style={{ fontSize: 12.5, color: "#92400E" }}>This replaces your edits. You can undo it afterwards.</span><button className="btn btn-primary btn-sm" onClick={() => generate(ask.trim())}>Regenerate</button><button className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>Cancel</button></>}
          {prev && !confirm && <button className="btn btn-ghost btn-sm" onClick={() => { setDraft(prev); setPrev(null); }}>Undo regenerate</button>}
          {v3.research && <span style={{ fontSize: 11.5, color: "#6B7280" }}>Uses your answers and the industry research.</span>}
        </span>
        {note && <span role="status" style={{ fontSize: 12, color: "#1D4ED8", lineHeight: 1.45 }}>{note}</span>}
      </div>
      {onBuild && <div style={{ border: "1px solid #E5E7EB", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Happy with the story?</span>
        <span style={{ fontSize: 13, color: "#4B5563", lineHeight: 1.55 }}>The AI uses it to draft the driving forces, rank them by impact and uncertainty, and write four futures for you to react to.</span>
        <button className="btn btn-primary" style={{ padding: "12px 16px", borderRadius: 12 }} disabled={!draft.focal || draft.focal.trim().length < 15} onClick={() => onBuild(draft)}><Icons.Sparkle size={14} stroke="#fff"/> Build my four futures</button>
      </div>}
    </div>
  );
}

function Onboarding({ navigate }) {
  const store = window.FM.useStore();
  const [v3, setV3] = useV3();
  const iv = v3.iv || {};
  const setA = (id, val) => setV3(cur => ({ iv: { ...(cur.iv || {}), [id]: val } }));
  const [phase, setPhase] = React.useState(v3.narrative ? "narrative" : "project");
  const [ci, setCi] = React.useState(0);
  const [touched, setTouched] = React.useState(false);
  const { end } = v3Years(v3.horizon);
  const ctx = { h: v3HLabel(v3.horizon), end };
  const projectOk = v3.projectName.trim().length >= 2 && !!v3.industry;
  const ch = V3_CHAPTERS[ci];
  const complete = (c) => c.qs.every(q => q.opt || (iv[q.id] || "").trim().length >= 4);
  const fillProject = () => setV3({ projectName: V3_EX.projectName, company: V3_EX.company, industry: V3_EX.industry, industryChosen: true });
  const fillChapter = (c) => setV3(cur => { const p = {}; c.qs.forEach(q => { p[q.id] = V3_EX[q.id]; }); return { iv: { ...(cur.iv || {}), ...p } }; });
  const next = () => { if (ci < V3_CHAPTERS.length - 1) setCi(ci + 1); else { setV3({ narrative: null }); setPhase("narrative"); } };
  const build = (n) => {
    const name = v3.projectName.trim() || (v3.company || "New") + " scenarios";
    store.setProject({ ...store.project, name, industry: v3.industry, focal_question: n.focal, horizon: v3.horizon, summary: n.situation });
    store.setOnboarding({ ...store.onboarding, focal: n.focal, refined: n.focal, horizon: v3.horizon, name, industry: v3.industry, interview: iv, narrative: n, complete: true, step: 3 });
    store.setAuthed(true);
    setV3({ narrative: n, futuresReady: false, plaus: {}, notes: {}, redrawn: {}, axisAlt: null, dest: null, markers: null });
    navigate("/app/futures");
  };
  const steps = ["Project", ...V3_CHAPTERS.map(c => v3Fill(c.title, ctx)), "Your story"];
  const stepNo = phase === "project" ? 0 : phase === "story" ? ci + 1 : steps.length - 1;
  const lbl = { fontSize: 13, fontWeight: 500, color: "#1E1B2E", display: "block", marginBottom: 6, lineHeight: 1.45 };
  const story = V3_CHAPTERS.slice(0, phase === "story" ? ci : V3_CHAPTERS.length).map(c => ({ c, said: c.qs.map(q => (iv[q.id] || "").trim()).filter(Boolean) }));
  return (
    <div data-screen-label="Onboarding v3" style={{ minHeight: "100vh", background: "#F5F5F5", display: "flex", flexDirection: "column" }}>
      <div style={{ background: "#fff", borderBottom: "1px solid #E5E7EB", padding: "14px 32px", display: "flex", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Icons.Logo size={26}/><span style={{ fontWeight: 600, fontSize: 14 }}>Scenaric.ai</span></div>
        <div style={{ marginLeft: "auto", fontSize: 13, color: "#6B7280", fontFamily: "var(--font-mono)" }}>About 8 minutes · {stepNo + 1} of {steps.length}</div>
      </div>
      <div style={{ height: 4, background: "#E5E7EB" }}><div style={{ height: "100%", background: "#F97316", width: ((stepNo + 1) / steps.length * 100) + "%", transition: "width .35s ease" }}></div></div>
      <div style={{ flex: 1, display: "flex", justifyContent: "center", padding: "36px 24px" }}>
        <div className="card" style={{ maxWidth: 1000, width: "100%", padding: 32, borderRadius: 20, display: "grid", gridTemplateColumns: "minmax(0,1fr) 280px", gap: 26, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <ol aria-label="Progress" style={{ display: "flex", gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
              {steps.map((s, i) => (
                <li key={s} aria-current={i === stepNo ? "step" : undefined} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
                  <div style={{ height: 3, borderRadius: 2, background: i < stepNo ? "#15803D" : i === stepNo ? "#F97316" : "#E5E7EB" }}></div>
                  <div style={{ fontSize: 9.5, fontFamily: "var(--font-mono)", letterSpacing: ".04em", color: i === stepNo ? "#C2410C" : i < stepNo ? "#15803D" : "#6B7280", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.toUpperCase()}</div>
                </li>
              ))}
            </ol>

            {phase === "project" && (
              <>
                <div>
                  <h1 style={{ fontSize: 25, fontWeight: 600, letterSpacing: "-0.02em", margin: "0 0 6px" }}>Let's set up your project</h1>
                  <p style={{ color: "#6B7280", fontSize: 14, margin: 0, lineHeight: 1.5 }}>A few basics first. Then we'll walk through your situation as a short story, and the AI will turn it into a narrative you can edit.</p>
                </div>
                <label style={{ display: "block" }}><span style={lbl}>Project name</span>
                  <input className="input" value={v3.projectName} onChange={e => setV3({ projectName: e.target.value })} placeholder="e.g. APAC Expansion 2030"></input>
                  {touched && v3.projectName.trim().length < 2 && <span role="alert" style={{ fontSize: 12, color: "#B91C1C" }}>Give the project a name.</span>}
                </label>
                <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
                  <legend style={lbl}>How far ahead should your scenarios look?</legend>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>
                    {V3_HORIZONS.map(([k, l, sub]) => (
                      <button key={k} type="button" aria-pressed={v3.horizon === k} onClick={() => setV3({ horizon: k })} style={{ textAlign: "left", padding: "10px 12px", borderRadius: 10, border: "1px solid " + (v3.horizon === k ? "#F97316" : "#E5E7EB"), background: v3.horizon === k ? "#FFF7ED" : "#fff", cursor: "pointer", fontFamily: "inherit" }}>
                        <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>{l}</span>
                        <span style={{ display: "block", fontSize: 11.5, color: "#6B7280", marginTop: 2 }}>{sub}</span>
                      </button>
                    ))}
                  </div>
                  <span style={{ fontSize: 12, color: "#6B7280" }}>Your scenarios will run to {v3Years(v3.horizon).span}. Long enough for things to change; short enough to act on.</span>
                </fieldset>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <label style={{ display: "block" }}><span style={lbl}>Company <span style={{ color: "#6B7280", fontWeight: 400 }}>· optional</span></span>
                    <input className="input" value={v3.company} onChange={e => setV3({ company: e.target.value })} placeholder="e.g. Helios Grid"></input>
                  </label>
                  <label style={{ display: "block" }}><span style={lbl}>Industry <span style={{ color: "#B91C1C" }} aria-hidden="true">*</span></span>
                    <select className="input" required aria-required="true" aria-invalid={touched && !v3.industry} value={v3.industry} onChange={e => setV3({ industry: e.target.value, industryChosen: true })} style={{ color: v3.industry ? "#1E1B2E" : "#6B7280", borderColor: touched && !v3.industry ? "#DC2626" : undefined }}>
                      <option value="" disabled>Choose your industry</option>
                      {V3_INDUSTRIES.map(x => <option key={x} value={x}>{x}</option>)}
                    </select>
                    {touched && !v3.industry && <span role="alert" style={{ fontSize: 12, color: "#B91C1C" }}>Choose an industry to continue.</span>}
                  </label>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="btn btn-primary" aria-disabled={!projectOk} style={{ opacity: projectOk ? 1 : 0.5 }} onClick={() => { setTouched(true); if (projectOk) setPhase("story"); }}>Start the story <Icons.ArrowRight size={12}/></button>
                  <button className="btn btn-ghost btn-sm" onClick={fillProject}>Use the example project</button>
                  {!projectOk && <span style={{ fontSize: 12, color: "#6B7280" }}>Project name and industry are required.</span>}
                </div>
              </>
            )}

            {phase !== "project" && story.length > 0 && (
              <details open={phase === "story"} style={{ border: "1px solid #F3F4F6", borderRadius: 12, padding: "10px 12px", background: "#FCFCFB" }}>
                <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 600, color: "#4B5563" }}>Your story so far</summary>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
                  {story.map(({ c, said }) => (
                    <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "#9A3412", letterSpacing: ".04em" }}>{v3Fill(c.title, ctx).toUpperCase()}</span>
                      <span style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.5 }}>{said.join(" · ") || "Skipped"}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {phase === "story" && ch && (
              <V3Bubble from="ai">
                <div style={{ fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: ".06em", color: "#C2410C", marginBottom: 4 }}>{ci + 1} OF {V3_CHAPTERS.length} · {v3Fill(ch.title, ctx).toUpperCase()}</div>
                <div style={{ marginBottom: 4, lineHeight: 1.55 }}>{v3Fill(ch.intro, ctx)}</div>
                <div style={{ fontSize: 11.5, color: "#9A3412", marginBottom: 12 }}>Feeds: {ch.feeds}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {ch.qs.map(q => (
                    <label key={q.id} style={{ display: "block" }}>
                      <span style={{ fontSize: 13, color: "#7C2D12", display: "block", marginBottom: 5, lineHeight: 1.45, fontWeight: 500 }}>{v3Fill(q.q, ctx)}{q.opt && <span style={{ color: "#78716C", fontWeight: 400 }}> · optional</span>}</span>
                      {q.big ? <textarea rows={2} className="input textarea" style={{ borderRadius: 12, padding: 11, fontSize: 14, lineHeight: 1.55, minHeight: 62 }} placeholder={q.ph} value={iv[q.id] || ""} onChange={e => setA(q.id, e.target.value)}></textarea>
                        : <input className="input" placeholder={q.ph} value={iv[q.id] || ""} onChange={e => setA(q.id, e.target.value)}></input>}
                    </label>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => ci ? setCi(ci - 1) : setPhase("project")}>← Back</button>
                  <button className="btn btn-primary btn-sm" disabled={!complete(ch)} style={{ opacity: complete(ch) ? 1 : 0.45 }} onClick={next}>{ci < V3_CHAPTERS.length - 1 ? "Continue" : "Write my narrative"} <Icons.ArrowRight size={12}/></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => fillChapter(ch)}>Fill with example answers</button>
                </div>
              </V3Bubble>
            )}

            {phase === "narrative" && (
              <>
                <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => { setCi(V3_CHAPTERS.length - 1); setPhase("story"); }}>← Change my answers</button>
                <V3Narrative v3={v3} setV3={setV3} onBuild={build}></V3Narrative>
              </>
            )}
          </div>
          <V3Research v3={v3} setV3={setV3}></V3Research>
        </div>
      </div>
    </div>
  );
}

window.Onboarding = Onboarding;
// Shared with Settings › Project (v3-settings.jsx).
window.V3Onb = { V3Narrative, V3Research, V3AutoText, CHAPTERS: V3_CHAPTERS, HORIZONS: V3_HORIZONS, INDUSTRIES: V3_INDUSTRIES, years: v3Years, hLabel: v3HLabel, fill: v3Fill };
window.useV3 = useV3;
window.ChatBubble = V3Bubble;
window.ONBOARDING_INTERVIEW = V3_CHAPTERS.map((c, i) => ({ ...c, eyebrow: c.title.toUpperCase(), tag: "ABCD"[i] }));
