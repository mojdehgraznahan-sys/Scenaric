// Home v2 — CEO view. Visual summary of Monitoring + Strategy. Toggle with the setup view (v1).
const HV_KEY = "scenaric.homeView";
const hvQuad = { sc1: "TR", sc2: "TL", sc3: "BR", sc4: "BL" }; // x = geopolitical alignment, y = market openness
const hvAxes = {
  x: { force: "US-China decoupling", plus: "Decoupling reverses", minus: "Decoupling deepens", name: "Geopolitical alignment" },
  y: { force: "ASEAN trade harmonisation", plus: "Openness", minus: "Fragmentation", name: "Market openness" },
};
const hvGood = "#059669", hvBad = "#DC2626";

function hvAxisAt(i) {
  const T = window.FM_DECISIONS.tracked;
  const val = (ax) => {
    const ev = T.filter(t => t.force === ax.force);
    const tot = ev.reduce((s, t) => s + t.impact * 4, 0) || 1;
    const v = ev.reduce((s, t) => s + (t.pole === ax.plus ? 1 : -1) * t.impact * t.hist[i], 0);
    return Math.max(-0.9, Math.min(0.9, (v / tot) * 2.4));
  };
  return { x: val(hvAxes.x), y: val(hvAxes.y) };
}
function hvMomentumSeries(scId) {
  const ev = window.FM_DECISIONS.tracked.filter(t => t.supports.includes(scId));
  return window.FM_DECISIONS.window.map((_, i) => ev.reduce((s, t) => s + (t.hist[i] - t.hist[0]) * t.impact, 0));
}
const hvQuadOf = (p) => (p.y >= 0 ? "T" : "B") + (p.x >= 0 ? "R" : "L");

function HomeViewToggle({ view, setView }) {
  return (
    <div style={{ display: "flex", border: "1px solid #E5E7EB", borderRadius: 8, overflow: "hidden", background: "#fff" }}>
      {[["setup", "Setup view"], ["ceo", "CEO view"]].map(([k, l]) => (
        <button key={k} onClick={() => setView(k)} style={{ border: "none", padding: "6px 12px", fontSize: 12.5, fontWeight: 500, cursor: "pointer", background: view === k ? "#1E1B2E" : "#fff", color: view === k ? "#fff" : "#374151" }}>{l}</button>
      ))}
    </div>
  );
}

function HvCard({ title, sub, right, children, style }) {
  return (
    <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12, minWidth: 0, ...style }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <div><div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>{title}</div>{sub && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 1.45 }}>{sub}</div>}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

function HvCompass({ target }) {
  const D = window.FM_DECISIONS, S = 360, pad = 34, c = S / 2, r = c - pad;
  const pts = D.window.map((_, i) => hvAxisAt(i));
  const P = (p) => [c + p.x * r, c - p.y * r];
  const now = P(pts[pts.length - 1]);
  const qRect = { TL: [pad, pad], TR: [c, pad], BL: [pad, c], BR: [c, c] };
  const sc = window.FM_DATA.scenarios;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} style={{ width: "100%", maxWidth: 440, display: "block", margin: "0 auto" }}>
      {sc.map(s => { const [x, y] = qRect[hvQuad[s.id]], isT = s.id === target; const lx = hvQuad[s.id][1] === "L" ? x + 10 : x + r - 10, ly = hvQuad[s.id][0] === "T" ? y + 20 : y + r - 12; return (
        <g key={s.id}>
          <rect x={x} y={y} width={r} height={r} fill={s.color} fillOpacity={isT ? 0.14 : 0.06}/>
          {isT && <rect x={x + 1} y={y + 1} width={r - 2} height={r - 2} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray="5 4"/>}
          <text x={lx} y={ly} textAnchor={hvQuad[s.id][1] === "L" ? "start" : "end"} fontSize="12" fontWeight="600" fill="#1E1B2E">{s.name}</text>
          {isT && <text x={lx} y={ly + (hvQuad[s.id][0] === "T" ? 14 : -14)} textAnchor={hvQuad[s.id][1] === "L" ? "start" : "end"} fontSize="9.5" fill={s.color} fontWeight="600" letterSpacing=".08em">TARGET</text>}
        </g>); })}
      <line x1={pad} x2={S - pad} y1={c} y2={c} stroke="#D1D5DB"/>
      <line y1={pad} y2={S - pad} x1={c} x2={c} stroke="#D1D5DB"/>
      <text x={c} y={pad - 10} textAnchor="middle" fontSize="10" fill="#6B7280">{hvAxes.y.plus} ↑</text>
      <text x={c} y={S - pad + 18} textAnchor="middle" fontSize="10" fill="#6B7280">↓ {hvAxes.y.minus}</text>
      <text x={pad - 8} y={c} textAnchor="middle" fontSize="10" fill="#6B7280" transform={`rotate(-90 ${pad - 10} ${c})`}>← {hvAxes.x.minus}</text>
      <text x={S - pad + 10} y={c} textAnchor="middle" fontSize="10" fill="#6B7280" transform={`rotate(90 ${S - pad + 12} ${c})`}>{hvAxes.x.plus} →</text>
      <polyline points={pts.map(p => P(p).join(",")).join(" ")} fill="none" stroke="#1E1B2E" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 3"/>
      {pts.slice(0, -1).map((p, i) => { const [x, y] = P(p); return <circle key={i} cx={x} cy={y} r="3" fill="#1E1B2E" fillOpacity={0.15 + i * 0.1}/>; })}
      <text x={P(pts[0])[0]} y={P(pts[0])[1] - 9} textAnchor="middle" fontSize="9.5" fill="#6B7280">12 wks ago</text>
      <circle cx={now[0]} cy={now[1]} r="13" fill="#1E1B2E" fillOpacity=".1"/>
      <circle cx={now[0]} cy={now[1]} r="6.5" fill="#1E1B2E" stroke="#fff" strokeWidth="2"/>
      <text x={now[0]} y={now[1] + 25} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1E1B2E">Today</text>
    </svg>
  );
}

function HvGauge({ health }) {
  const W = 240, cx = W / 2, cy = 118, R = 92;
  const pos = { "Off course": 0.16, "At risk": 0.42, "Holding": 0.6, "On course": 0.84 }[health.label];
  const pt = (p, rr) => [cx - rr * Math.cos(Math.PI * p), cy - rr * Math.sin(Math.PI * p)];
  const arc = (a, b) => { const [x1, y1] = pt(a, R), [x2, y2] = pt(b, R); return `M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`; };
  const bands = [[0, .33, "#FCA5A5", "Off course"], [.335, .665, "#FCD34D", "At risk"], [.67, 1, "#6EE7B7", "On course"]];
  const [nx, ny] = pt(pos, R - 18);
  return (
    <svg viewBox={`0 0 ${W} 140`} style={{ width: "100%", maxWidth: 260, display: "block", margin: "0 auto" }}>
      {bands.map(b => <path key={b[3]} d={arc(b[0], b[1])} stroke={b[2]} strokeWidth="16" fill="none"/>)}
      {bands.map(b => { const [x, y] = pt((b[0] + b[1]) / 2, R + 20); return <text key={b[3]} x={x} y={y} textAnchor="middle" fontSize="9.5" fill="#6B7280">{b[3]}</text>; })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#1E1B2E" strokeWidth="3" strokeLinecap="round"/>
      <circle cx={cx} cy={cy} r="6" fill="#1E1B2E"/>
    </svg>
  );
}

function HvMomentum({ s, isT, min, max }) {
  const D = window.FM_DECISIONS, W = 220, H = 64, ser = hvMomentumSeries(s.id), m = window.DecisionModel.momentum(s.id);
  const x = (i) => 4 + i * ((W - 8) / (ser.length - 1)), y = (v) => H - 6 - ((v - min) / ((max - min) || 1)) * (H - 12);
  const hits = D.signposts.filter(p => p.scenario === s.id && p.state === "hit" && p.hitAt != null);
  return (
    <div style={{ border: isT ? "1.5px solid " + s.color : "1px solid #E5E7EB", borderRadius: 10, padding: 12, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: 999, background: s.color }}/>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{s.name}</span>
        <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: m.score > 0 ? "#1E1B2E" : "#6B7280" }}>{m.label}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block", marginTop: 8 }}>
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#E5E7EB" strokeDasharray="3 3"/>
        <path d={`M${x(0)} ${y(0)} ` + ser.map((v, i) => `L${x(i)} ${y(v)}`).join(" ") + ` L${x(ser.length - 1)} ${y(0)} Z`} fill={s.color} fillOpacity={isT ? .16 : .08}/>
        <polyline points={ser.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2"/>
        {hits.map(p => <g key={p.id}><title>{p.name}</title><rect x={x(p.hitAt) - 4} y={y(ser[p.hitAt]) - 4} width="8" height="8" transform={`rotate(45 ${x(p.hitAt)} ${y(ser[p.hitAt])})`} fill="#fff" stroke="#1E1B2E" strokeWidth="1.5"/></g>)}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#9CA3AF", fontFamily: "var(--font-mono)", marginTop: 2 }}><span>{D.window[0]}</span><span>{D.window[D.window.length - 1]}</span></div>
    </div>
  );
}

function HvDiverging({ target }) {
  const M = window.DecisionModel;
  const rows = window.FM_DECISIONS.tracked.filter(t => M.delta(t) !== 0)
    .map(t => ({ t, v: M.delta(t) * t.impact * (t.supports.includes(target) ? 1 : -1) }))
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 6);
  const max = Math.max(...rows.map(r => Math.abs(r.v)), 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(140px,44%)", gap: 12, fontSize: 10.5, color: "#9CA3AF", fontFamily: "var(--font-mono)", textTransform: "uppercase", letterSpacing: ".06em" }}>
        <span/><div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: hvBad }}>← Hurts target</span><span style={{ color: hvGood }}>Helps →</span></div>
      </div>
      {rows.map(({ t, v }) => (
        <div key={t.evId} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(140px,44%)", gap: 12, alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.35 }}>{t.title}</div>
            <div style={{ fontSize: 11, color: "#9CA3AF", fontFamily: "var(--font-mono)", marginTop: 1 }}>{M.lvl(t.hist[0])} → {M.lvl(t.hist[t.hist.length - 1])}</div>
          </div>
          <div style={{ position: "relative", height: 16 }}>
            <div style={{ position: "absolute", left: "50%", top: -4, bottom: -4, width: 1, background: "#D1D5DB" }}/>
            <div style={{ position: "absolute", top: 2, height: 12, borderRadius: 3, background: v > 0 ? hvGood : hvBad, width: (Math.abs(v) / max) * 50 + "%", [v > 0 ? "left" : "right"]: "50%" }}/>
          </div>
        </div>))}
    </div>
  );
}

function HvSignposts({ target }) {
  const D = window.FM_DECISIONS, M = window.DecisionModel;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {window.FM_DATA.scenarios.map(s => { const prog = M.progress(s.id), sps = D.signposts.filter(p => p.scenario === s.id); return (
        <div key={s.id} style={{ display: "grid", gridTemplateColumns: "132px minmax(0,1fr) auto", gap: 12, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: s.id === target ? 600 : 500 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: s.color, flexShrink: 0 }}/>{s.name}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 3 }}>
            {D.phases.map((p, i) => <span key={p} title={p} style={{ height: 8, borderRadius: 2, background: i < prog ? s.color : "#F3F4F6" }}/>)}
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            {sps.map(p => <span key={p.id} title={p.name + " · " + p.state} style={{ width: 12, height: 12, borderRadius: 999, border: "2px solid " + (p.state === "not yet" ? "#E5E7EB" : s.color), background: p.state === "hit" ? s.color : p.state === "approaching" ? `linear-gradient(90deg, ${s.color} 50%, #fff 50%)` : "#fff" }}/>)}
          </div>
        </div>); })}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11, color: "#6B7280", borderTop: "1px solid #F3F4F6", paddingTop: 10 }}>
        <span>Bar: storyline phases reached ({D.phases[0]} → {D.phases[4]})</span>
        <span>● hit · ◐ approaching · ○ not yet</span>
      </div>
    </div>
  );
}

function HvRouteMini({ target, moves }) {
  const D = window.FM_DECISIONS, route = (D.routes[target] || []).map(m => ({ ...m, status: moves[m.id] || m.status }));
  const whens = ["Now", "2027", "2028", "2029–30"], lanes = [["noregret", "No-regret"], ["shaping", "Shaping"], ["hedge", "Hedges"]];
  const col = { active: ["#ECFDF5", "#065F46", "#A7F3D0"], planned: ["#F9FAFB", "#374151", "#E5E7EB"], held: ["#fff", "#6B7280", "#E5E7EB"], armed: ["#FFFBEB", "#B45309", "#FDE68A"], paused: ["#EFF6FF", "#1D4ED8", "#BFDBFE"] };
  if (!route.length) return <div style={{ fontSize: 12.5, color: "#6B7280" }}>No route drafted for this target yet.</div>;
  return (
    <div style={{ overflowX: "auto" }}>
      <div style={{ display: "grid", gridTemplateColumns: "76px repeat(4,minmax(110px,1fr))", minWidth: 540, gap: 4 }}>
        <span/>{whens.map(w => <span key={w} style={{ ...dcMono, padding: "0 2px 4px" }}>{w}</span>)}
        {lanes.map(([id, name]) => <React.Fragment key={id}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "#374151", paddingTop: 5 }}>{name}</span>
          {whens.map(w => <div key={w} style={{ display: "flex", flexDirection: "column", gap: 3, background: "#FAFAFA", borderRadius: 6, padding: 3, minHeight: 28 }}>
            {route.filter(m => m.lane === id && m.when === w).map(m => { const c = col[m.status]; return <span key={m.id} title={m.title + " · " + m.status} style={{ fontSize: 10.5, lineHeight: 1.3, padding: "3px 6px", borderRadius: 4, background: c[0], color: c[1], border: "1px " + (m.status === "held" ? "dashed " : "solid ") + c[2], overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.title}</span>; })}
          </div>)}
        </React.Fragment>)}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 11, color: "#6B7280", marginTop: 8 }}>
        {Object.entries(col).map(([k, c]) => <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 4, textTransform: "capitalize" }}><span style={{ width: 9, height: 9, borderRadius: 2, background: c[0], border: "1px solid " + c[2] }}/>{k}</span>)}
      </div>
    </div>
  );
}

function PageHomeV2({ navigate }) {
  const D = window.FM_DECISIONS, M = window.DecisionModel, store = window.FM.useStore();
  const [ds] = window.useDecisions();
  const target = dcScen(ds.target), health = M.health(ds.target);
  const scs = window.FM_DATA.scenarios;
  const leading = [...scs].sort((a, b) => M.momentum(b.id).score - M.momentum(a.id).score)[0];
  const pending = D.actions.filter(a => ds.actions[a.id] === "pending");
  const all = scs.flatMap(s => hvMomentumSeries(s.id));
  const mn = Math.min(0, ...all), mx = Math.max(0, ...all);
  const toneCol = { low: hvGood, mid: "#D97706", high: hvBad }[health.tone];
  const offCourse = [...health.weakening, ...health.blockersRising][0];
  const grid2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,400px),1fr))", gap: 14 };
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "8px 24px 24px" }} className="scroll-y">
      <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{store.project.name} · {D.window[D.window.length - 1]}, 2026</div>
            <h1 style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.25, textWrap: "pretty", maxWidth: 760 }}>
              Evidence is building fastest toward {leading.name}. Your route to {target.name} is <span style={{ color: toneCol }}>{health.label.toLowerCase()}</span>.
            </h1>
            <div style={{ fontSize: 13, color: "#6B7280", marginTop: 6 }}>{pending.length} decision{pending.length === 1 ? "" : "s"} waiting · last scan {D.lastScan} · {D.sourcesScanned} sources</div>
          </div>
        </div>

        <div className="hv-top-wrap" style={{ display: "contents" }}>
        <style>{`.hv-top{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}@media(min-width:1100px){.hv-top{grid-template-columns:minmax(0,2fr) minmax(300px,1fr)}}`}</style>
        <div className="hv-top">
          <HvCard title="Futures compass" sub="Where the balance of event likelihoods on your two axes sits now, and where it sat over the last 12 weeks. This shows the direction of the evidence, not a forecast. Momentum, below, measures change instead.">
            <HvCompass target={ds.target}/>
          </HvCard>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <HvCard title="Route health" sub={`Toward ${target.name}`} right={<button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/strategy")}>Route</button>}>
              <HvGauge health={health}/>
              <div style={{ textAlign: "center", marginTop: -6 }}>
                <div style={{ fontSize: 18, fontWeight: 600, color: toneCol }}>{health.label}</div>
                {offCourse && <div style={{ fontSize: 12, color: "#4B5563", marginTop: 4, lineHeight: 1.45 }}>Pulling off course: {offCourse.title}</div>}
              </div>
            </HvCard>
            <HvCard title="Decisions waiting" right={<button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/strategy")}>All {pending.length}</button>} style={{ flex: 1 }}>
              {pending.slice(0, 2).map(a => (
                <div key={a.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ ...dcMono, display: "flex", gap: 6 }}><Icons.Bell size={11}/> Waiting {a.raised}</div>
                  <DcActionCard a={a} status="pending" onAct={window.dcAct} compact/>
                </div>))}
              {!pending.length && <div style={{ fontSize: 13, color: "#6B7280" }}>Nothing waiting.</div>}
            </HvCard>
          </div>
        </div>

        <HvCard title="Scenario momentum" sub="Change in supporting evidence since mid-July. ◆ marks a signpost that fired. Momentum is relative and never a probability. All four futures stay plausible." right={<button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/monitoring")}>Monitoring</button>}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10 }}>
            {[...scs].sort((a, b) => (b.id === ds.target) - (a.id === ds.target)).map(s => <HvMomentum key={s.id} s={s} isT={s.id === ds.target} min={mn} max={mx}/>)}
          </div>
        </HvCard>

        <div style={grid2}>
          <HvCard title="What moved" sub={`Event likelihood changes, weighted by impact, relative to ${target.name}.`}>
            <HvDiverging target={ds.target}/>
          </HvCard>
          <HvCard title="Signpost progress" sub="How far each future's storyline has advanced, and which of its signposts have fired.">
            <HvSignposts target={ds.target}/>
          </HvCard>
        </div>

        <HvCard title={`Route to ${target.name}`} sub="Moves in motion from now to 2030. Accepted decisions update this map." right={<button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/strategy")}>Open Strategy</button>}>
          <HvRouteMini target={ds.target} moves={ds.moves}/>
        </HvCard>
        </div>
      </div>
    </div>
  );
}

function PageHome({ navigate }) {
  const [view, setViewS] = React.useState(() => localStorage.getItem(HV_KEY) || "ceo");
  const [briefing, setBriefing] = React.useState(false);
  const setView = (v) => { localStorage.setItem(HV_KEY, v); setViewS(v); };
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div style={{ padding: "16px 24px 0", flexShrink: 0 }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <HomeViewToggle view={view} setView={setView}/>
          <button className="btn btn-ghost btn-sm" onClick={() => setBriefing(true)}><Icons.File size={12}/> Executive briefing</button>
        </div>
      </div>
      {view === "ceo" ? <PageHomeV2 navigate={navigate}/> : <window.PageDashboard navigate={navigate}/>}
      {briefing && <DcBriefing onClose={() => setBriefing(false)}/>}
    </div>
  );
}

Object.assign(window, { PageHome, PageHomeV2 });
