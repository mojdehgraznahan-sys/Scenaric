// Strategy v2: choose a target future → map levers → route of moves → act on Monitoring's recommendations.
function PageStrategy({ navigate }) {
  const D = window.FM_DECISIONS, M = window.DecisionModel;
  const store = window.FM.useStore();
  const scenarios = window.FM_DATA.scenarios;
  const [ds, set] = window.useDecisions();
  const [briefing, setBriefing] = React.useState(false);
  const [showDone, setShowDone] = React.useState(false);
  const target = dcScen(ds.target), health = M.health(ds.target), lev = M.levers(ds.target);
  const route = [...(D.routes[ds.target] || []).map(m => Object.assign({}, m, { status: ds.moves[m.id] || m.status })), ...window.inRouteMoves(ds)];
  const pending = D.actions.filter(a => ds.actions[a.id] === "pending");
  const handled = D.actions.filter(a => ds.actions[a.id] !== "pending");
  const toneCol = { low: "#10B981", mid: "#F59E0B", high: "#EF4444" }[health.tone];
  const card = { padding: 20 };
  const H = (t, sub, right) => (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
      <div><div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>{t}</div>{sub && <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 2, maxWidth: 640 }}>{sub}</div>}</div>{right}
    </div>);
  const linkLabel = (l) => {
    if (l.kind === "initiative") return { k: "Targets", v: l.label };
    if (l.kind === "event") { const e = dcEvent(l.ref); return { k: "Event", v: e ? e.title : l.ref }; }
    if (l.kind === "signpost") { const p = D.signposts.find(x => x.id === l.ref); return { k: "Trigger", v: p ? p.name : l.ref }; }
    const o = (store.strategies || window.FM_DATA.strategies).find(x => x.id === l.ref); return { k: "Option", v: o ? o.name : l.ref };
  };
  const stStyle = {
    active: { bg: "#ECFDF5", fg: "#065F46" }, planned: { bg: "#F3F4F6", fg: "#374151" }, held: { bg: "#F9FAFB", fg: "#6B7280" },
    armed: { bg: "#FFFBEB", fg: "#B45309" }, paused: { bg: "#EFF6FF", fg: "#1D4ED8" },
  };
  const lanes = [
    { id: "noregret", name: "No-regret", sub: "Do now. Pays off in all four futures." },
    { id: "shaping", name: "Shaping", sub: "Make the events that lead to the target more likely." },
    { id: "hedge", name: "Hedges", sub: "Held in reserve. Triggered if another future gains ground." },
  ];
  const whens = ["Now", "2027", "2028", "2029–30"];

  const LeverCol = ({ title, sub, items, kind }) => (
    <div style={{ border: "1px solid #E5E7EB", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
      <div><div style={{ fontSize: 13, fontWeight: 600 }}>{title} <span style={{ color: "#9CA3AF", fontWeight: 400 }}>{items.length}</span></div><div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{sub}</div></div>
      {items.map(t => {
        const d = M.delta(t), last = t.hist[t.hist.length - 1];
        const good = kind === "block" ? d < 0 : d > 0;
        return (
          <div key={t.evId} style={{ borderTop: "1px solid #F3F4F6", paddingTop: 8, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.4 }}>{t.title}</div>
              <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>{M.lvl(last)}{kind === "block" ? (t.lever === "influence" ? " · reduce" : " · hedge") : ""}</div>
            </div>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 600, color: d === 0 ? "#9CA3AF" : good ? "#047857" : "#B91C1C" }}>{d > 0 ? "↑" : d < 0 ? "↓" : "→"}</span>
          </div>);
      })}
    </div>);

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 20 }} className="scroll-y">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card" style={card}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Strategy</h2>
              <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>Steer toward the future you want, and be ready for the other three.</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setBriefing(true)}><Icons.File size={12}/> Executive briefing</button>
          </div>
          <div style={{ ...dcMono, margin: "18px 0 8px" }}>Target future</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 8 }}>
            {scenarios.map(s => { const on = s.id === ds.target, m = M.momentum(s.id); return (
              <button key={s.id} onClick={() => set({ target: s.id })} style={{ textAlign: "left", cursor: "pointer", borderRadius: 10, padding: "10px 12px", background: on ? "#fff" : "#FAFAFA", border: on ? "1.5px solid " + s.color : "1px solid #E5E7EB" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 600, color: "#1E1B2E" }}><span style={{ width: 8, height: 8, borderRadius: 999, background: s.color }}/>{s.name}</div>
                <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 3 }}>{s.tagline} · {m.label}</div>
              </button>); })}
          </div>
          <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 8 }}>The target is your strategic choice, not a score on the scenario. All four futures stay on the board, and every move below is still tested against each one.</div>
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
            <div style={{ borderLeft: "3px solid " + toneCol, paddingLeft: 12 }}>
              <div style={dcMono}>Route health</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 2 }}>{health.label}</div>
            </div>
            <div><div style={dcMono}>Gaining</div><div style={{ fontSize: 12.5, color: "#374151", marginTop: 4, lineHeight: 1.45 }}>{health.gaining.map(t => t.title).join(" · ") || "None"}</div></div>
            <div><div style={dcMono}>Pulling you off course</div><div style={{ fontSize: 12.5, color: "#374151", marginTop: 4, lineHeight: 1.45 }}>{[...health.weakening, ...health.blockersRising].map(t => t.title).join(" · ") || "None"}</div></div>
          </div>
        </div>

        <div className="card" style={card}>
          {H("Recommended actions", `${pending.length} waiting · sent from Monitoring when the evidence crossed a threshold`,
            handled.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setShowDone(!showDone)}>{showDone ? "Hide" : "Show"} {handled.length} handled</button>)}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))", gap: 10 }}>
            {pending.map(a => <DcActionCard key={a.id} a={a} status="pending" onAct={(x, st) => { window.dcAct(x, st); if (st === "accepted" && x.effect.navigate) navigate(x.effect.navigate); }}/>)}
            {showDone && handled.map(a => <DcActionCard key={a.id} a={a} status={ds.actions[a.id]} onAct={window.dcAct} compact/>)}
          </div>
          {!pending.length && !showDone && <div style={{ fontSize: 13, color: "#6B7280" }}>Nothing waiting. New recommendations arrive after each daily scan.</div>}
        </div>

        <div className="card" style={card}>
          {H(`Levers toward ${target.name}`, "The events that lead to your target, grouped by what you can do about each one.")}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
            <LeverCol title="Shape" sub="You can make these happen yourself." items={lev.shape} kind="sup"/>
            <LeverCol title="Influence" sub="Make these more likely with partners." items={lev.influence} kind="sup"/>
            <LeverCol title="Watch" sub="Outside your control. Research or hedge." items={lev.watch} kind="sup"/>
            <LeverCol title="Blockers" sub="These pull toward other futures. Reduce or hedge." items={lev.block} kind="block"/>
          </div>
        </div>

        <StInitiatives target={target} ds={ds} set={set}/>

        <div className="card" style={card}>
          {H(`Route to ${target.name}`, "Every move is tied to the event it pushes or the signpost that triggers it. Accepted actions update this map.")}
          {route.length ? (
            <div style={{ overflowX: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "170px repeat(4,minmax(170px,1fr))", minWidth: 860, border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}/>
                {whens.map(w => <div key={w} style={{ ...dcMono, color: "#6B7280", padding: "10px 12px", background: "#F9FAFB", borderBottom: "1px solid #E5E7EB", borderLeft: "1px solid #F3F4F6" }}>{w}</div>)}
                {lanes.map((ln, li) => <React.Fragment key={ln.id}>
                  <div style={{ padding: 12, borderTop: li ? "1px solid #F3F4F6" : "none" }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{ln.name}</div>
                    <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 2, lineHeight: 1.4 }}>{ln.sub}</div>
                  </div>
                  {whens.map(w => (
                    <div key={w} style={{ padding: 8, borderTop: li ? "1px solid #F3F4F6" : "none", borderLeft: "1px solid #F3F4F6", display: "flex", flexDirection: "column", gap: 6 }}>
                      {route.filter(m => m.lane === ln.id && m.when === w).map(m => { const l = linkLabel(m.link), c = stStyle[m.status]; return (
                        <div key={m.id} style={{ border: "1px solid " + (m.status === "armed" ? "#FDE68A" : m.status === "paused" ? "#BFDBFE" : "#E5E7EB"), borderStyle: m.status === "held" ? "dashed" : "solid", borderRadius: 8, padding: "8px 10px", background: "#fff" }}>
                          {m.initiative && <span style={{ ...dcMono, fontSize: 9.5, color: "#C2410C", display: "block", marginBottom: 3 }}>Initiative</span>}
                          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.35 }}>{m.title}</div>
                          <div style={{ fontSize: 11, color: "#6B7280", marginTop: 4, lineHeight: 1.4 }}><span style={{ color: "#9CA3AF" }}>{m.push ? "Pushes" : l.k}:</span> {l.v}</div>
                          <span className="badge" style={{ marginTop: 6, background: c.bg, color: c.fg, fontSize: 10, textTransform: "capitalize" }}>{m.status}</span>
                        </div>); })}
                    </div>))}
                </React.Fragment>)}
              </div>
            </div>
          ) : (
            <div style={{ border: "1px dashed #E5E7EB", borderRadius: 12, padding: 24, textAlign: "center" }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>No route to {target.name} yet</div>
              <div style={{ fontSize: 12.5, color: "#6B7280", margin: "4px auto 12px", maxWidth: 420 }}>AI drafts no-regret, shaping and hedge moves from this future's levers and signposts. You review the draft before anything is added.</div>
              <button className="btn btn-primary btn-sm"><Icons.Sparkle size={12}/> Draft route</button>
            </div>)}
        </div>

        {ds.revision === "proposed" && (
          <div className="card" style={{ ...card, border: "1px solid #FED7AA", background: "#FFFBF5" }}>
            {H("Proposed strategy revision", `The evidence has moved since this strategy was set on ${D.revision.since}.`,
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={() => set({ revision: "applied" })}>Apply revision</button>
                <button className="btn btn-ghost btn-sm" style={{ background: "#fff" }} onClick={() => navigate("/app/matrix")}>Rebuild scenarios</button>
                <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => set({ revision: "dismissed" })}>Dismiss</button>
              </div>)}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {D.revision.items.map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "96px 1fr", gap: 10, fontSize: 13, lineHeight: 1.5 }}><span style={{ ...dcMono, color: "#C2410C", paddingTop: 2 }}>{r.kind}</span><span>{r.text}</span></div>)}
            </div>
            <div style={{ fontSize: 12, color: "#9A3412", marginTop: 10 }}>Rebuilding scenarios opens the re-axis review in the Matrix. Your current scenarios and route are saved as a snapshot.</div>
          </div>)}

        <div className="card" style={card}>
          {H("Wind tunnel", "How each option performs in all four futures. A route that only works in the target leaves you exposed.")}
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 720, border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(240px,2fr) repeat(4,1fr) 130px", background: "#F9FAFB", borderBottom: "1px solid #E5E7EB", padding: "10px 14px", ...dcMono, color: "#6B7280" }}>
                <div>Option</div>
                {scenarios.map(s => <div key={s.id} style={{ textAlign: "center", color: s.id === ds.target ? s.color : undefined, fontWeight: s.id === ds.target ? 600 : 500 }}>{s.name}</div>)}
                <div style={{ textAlign: "center" }}>Verdict</div>
              </div>
              {(store.strategies || window.FM_DATA.strategies).map((st, i) => {
                const n = st.robustIn.length, inT = st.robustIn.includes(target.name);
                const verdict = n >= 3 ? ["Robust", "badge-low"] : inT ? ["Depends on target", "badge-mid"] : ["Hedge", "badge-mid"];
                return (
                  <div key={st.id} style={{ display: "grid", gridTemplateColumns: "minmax(240px,2fr) repeat(4,1fr) 130px", padding: "12px 14px", alignItems: "center", borderTop: i ? "1px solid #F3F4F6" : "none" }}>
                    <div><div style={{ fontSize: 13.5, fontWeight: 600 }}>{st.name}</div><div style={{ fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 1.45 }}>{st.notes}</div></div>
                    {scenarios.map(s => { const ok = st.robustIn.includes(s.name); return (
                      <div key={s.id} style={{ display: "flex", justifyContent: "center", background: s.id === ds.target ? "#FAFAFA" : "transparent", alignSelf: "stretch", alignItems: "center" }}>
                        <span style={{ width: 22, height: 22, borderRadius: 999, background: ok ? "#ECFDF5" : "#FEF2F2", color: ok ? "#10B981" : "#EF4444", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 600 }}>{ok ? "✓" : "·"}</span>
                      </div>); })}
                    <div style={{ textAlign: "center" }}><span className={"badge " + verdict[1]} style={{ fontSize: 10 }}>{verdict[0]}</span></div>
                  </div>);
              })}
            </div>
          </div>
        </div>
      </div>
      {briefing && <DcBriefing onClose={() => setBriefing(false)}/>}
    </div>
  );
}

window.PageStrategy = PageStrategy;
