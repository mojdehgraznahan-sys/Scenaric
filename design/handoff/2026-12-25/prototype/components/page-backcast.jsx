// App v2 — Backcast pages (Futures, Event chains, Responses, Signposts) wired into the main store.
const BCP_KEY = "fm.v2.bc";
function bcpInit() { return { futuresReady: false, destYear: null, desir: {}, postcards: JSON.parse(JSON.stringify(BC.POSTCARDS)), chains: {}, chainSc: "sc1", stances: {}, status: { ...BC.STATUS }, feed: [] }; }

function useBackcast() {
  const store = window.FM.useStore();
  const [raw, setRaw] = window.FM.usePersistentState(BCP_KEY, bcpInit());
  const st = { ...bcpInit(), ...raw };
  const set = (p) => setRaw(prev => ({ ...bcpInit(), ...prev, ...p }));
  const S = new Date().getFullYear();
  const horizon = store.project.horizon || (store.onboarding && store.onboarding.horizon) || "5-10 years";
  const opts = BC.yearOptions(horizon, S);
  const Y = opts.includes(st.destYear) ? st.destYear : opts[0];
  const scs = BC.SCENARIOS.map(s => { const m = (store.scenarios || []).find(x => x.id === s.id); return m ? { ...s, name: m.name || s.name, color: m.color || s.color } : s; });
  const company = BC.PROJECT.company;
  const focal = store.project.focal_question || BC.PROJECT.focal;
  const chains = Object.fromEntries(scs.map(s => { const c = st.chains[s.id]; return [s.id, c && c.Y === Y && c.S === S ? c.events : BC.buildChain(s.id, S, Y)]; }));
  const setChain = (id, events) => setRaw(prev => ({ ...bcpInit(), ...prev, chains: { ...(prev.chains || {}), [id]: { Y, S, events } } }));
  const actSt = { ...st, events: scs.flatMap(s => chains[s.id]), desir: Object.fromEntries(scs.map(s => [s.id, BC.desirClass(st.desir[s.id])])) };
  return { st, set, S, Y, opts, horizon, scs, company, focal, chains, setChain, actSt };
}

function BcpPage({ bc, eyebrow, title, sub, children, back, next }) {
  return (
    <div className="scroll-y" style={{ flex: 1, overflowY: "auto", background: "#F7F7F5" }}>
      <div className="bc-wrap" style={{ maxWidth: 1180 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: "1 1 480px" }}>
            <span style={{ ...bcUi.mono, color: "var(--orange-700)" }}>{eyebrow}</span>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}>{title}</h1>
            {sub && <div style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.5, textWrap: "pretty" }}>{sub}</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ fontSize: 11, color: "#6B7280" }}>Target year <span style={{ color: "#9CA3AF" }}>· horizon {bc.horizon}</span></span>
            <select className="input" value={bc.Y} onChange={e => bc.set({ destYear: +e.target.value })} style={{ height: 34, padding: "0 10px", fontSize: 13, fontWeight: 600 }}>{bc.opts.map(y => <option key={y} value={y}>{y}</option>)}</select>
          </div>
        </div>
        {children}
        {(back || next) && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 10, borderTop: "1px solid #E5E7EB" }}>
            {back ? <button className="btn btn-ghost btn-sm" onClick={back.go}>← {back.label}</button> : <span></span>}
            {next && <button className="btn btn-primary" onClick={next.go}>{next.label} →</button>}
          </div>
        )}
      </div>
    </div>
  );
}

function bcpScrollTop() { const el = document.querySelector(".bc-wrap"); if (el && el.parentElement) el.parentElement.scrollTop = 0; }

function PageFutures({ navigate }) {
  const bc = useBackcast();
  return (
    <BcpPage bc={bc} eyebrow={"Scenarios · step 1 of 2"} title={"Four futures from " + bc.Y} sub={bc.focal}
      back={{ label: "Knowledge Base", go: () => navigate("/app/knowledge") }}
      next={bc.st.futuresReady ? { label: "Walk back from " + bc.Y, go: () => { bc.set({ chainSc: bc.scs[0].id }); navigate("/app/chains"); } } : null}>
      <Bc2Futures st={bc.st} set={bc.set} Y={bc.Y} S={bc.S} scs={bc.scs} company={bc.company} focal={bc.focal} chains={bc.chains}></Bc2Futures>
    </BcpPage>
  );
}

function PageChains({ navigate }) {
  const bc = useBackcast();
  const i = Math.max(0, bc.scs.findIndex(s => s.id === bc.st.chainSc));
  const s = bc.scs[i];
  const go = (p) => { bc.set(p); bcpScrollTop(); };
  return (
    <BcpPage bc={bc} eyebrow={"Scenarios · step 2 of 2 · future " + (i + 1) + " of " + bc.scs.length} title={"How we got to " + bc.Y + ": " + s.name}
      back={i > 0 ? { label: bc.scs[i - 1].name, go: () => go({ chainSc: bc.scs[i - 1].id }) } : { label: "Futures", go: () => navigate("/app/futures") }}
      next={i < bc.scs.length - 1 ? { label: "Next future: " + bc.scs[i + 1].name, go: () => go({ chainSc: bc.scs[i + 1].id }) } : { label: "Decide responses", go: () => navigate("/app/responses") }}>
      <Bc2Chains st={bc.st} Y={bc.Y} S={bc.S} scs={bc.scs} chains={bc.chains} setChain={bc.setChain} sc={s.id} setSc={v => bc.set({ chainSc: v })} focal={bc.focal}></Bc2Chains>
    </BcpPage>
  );
}

function PageResponses({ navigate }) {
  const bc = useBackcast();
  return (
    <BcpPage bc={bc} eyebrow="Decisions" title="Shape the path"
      back={{ label: "Event chains", go: () => navigate("/app/chains") }}
      next={{ label: "Test in the wind tunnel", go: () => navigate("/app/strategy") }}>
      <BcRespond st={bc.actSt} set={bc.set} Y={bc.Y} S={bc.S} scs={bc.scs}></BcRespond>
    </BcpPage>
  );
}

function PageSignposts({ navigate }) {
  const bc = useBackcast();
  return (
    <BcpPage bc={bc} eyebrow="Tracking" title="Signposts"
      back={{ label: "Strategy", go: () => navigate("/app/strategy") }}
      next={{ label: "Open monitoring", go: () => navigate("/app/monitoring") }}>
      <BcMonitor st={bc.actSt} set={bc.set} Y={bc.Y} S={bc.S} scs={bc.scs}></BcMonitor>
    </BcpPage>
  );
}

Object.assign(window, { PageFutures, PageChains, PageResponses, PageSignposts });
