// Monitoring v2: track event likelihoods → trace to scenarios → discover new events → emit actions.

function PageMonitoring({ navigate }) {
  const D = window.FM_DECISIONS, M = window.DecisionModel;
  const scenarios = window.FM_DATA.scenarios;
  const [ds, set] = window.useDecisions();
  const [filter, setFilter] = React.useState("All");
  const [briefing, setBriefing] = React.useState(false);
  const target = dcScen(ds.target), health = M.health(ds.target);
  const pending = D.actions.filter(a => ds.actions[a.id] === "pending");
  const helps = (t) => t.supports.includes(ds.target);
  const rows = D.tracked.filter(t => filter === "All" ? true : filter === "Helps target" ? helps(t) : filter === "Works against" ? !helps(t) : M.delta(t) !== 0)
    .sort((a, b) => Math.abs(M.delta(b) * b.impact) - Math.abs(M.delta(a) * a.impact));
  const unfit = D.inbox.filter(n => !n.fits && ds.inbox[n.id] === "pending");
  const toneCol = { low: "#10B981", mid: "#F59E0B", high: "#EF4444" }[health.tone];
  const sectionH = (t, sub, right) => (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 10, flexWrap: "wrap" }}>
      <div><div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>{t}</div>{sub && <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 2 }}>{sub}</div>}</div>{right}
    </div>);

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 20 }} className="scroll-y">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Monitoring</h2>
              <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>Which future is arriving, what moved it, and what to do about it.</div>
              <div style={{ ...dcMono, marginTop: 8 }}>Last scan {D.lastScan} · {D.sourcesScanned} sources · next 06:00 tomorrow</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setBriefing(true)}><Icons.File size={12}/> Executive briefing</button>
              <button className="btn btn-primary btn-sm" onClick={() => navigate("/app/strategy")}>{pending.length} actions in Strategy <Icons.ArrowRight size={12}/></button>
            </div>
          </div>
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 16, alignItems: "center", border: "1px solid " + target.color, borderRadius: 12, padding: "14px 16px" }}>
            <div>
              <div style={dcMono}>Target future</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}><span style={{ width: 9, height: 9, borderRadius: 999, background: target.color }}/><span style={{ fontSize: 16, fontWeight: 600 }}>{target.name}</span></div>
            </div>
            <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.55 }}>
              <b style={{ color: toneCol }}>{health.label}.</b> {health.gaining.length} supporting event{health.gaining.length === 1 ? "" : "s"} gaining, {health.weakening.length} weakening{health.weakening[0] ? ` (${health.weakening[0].title})` : ""}. {health.blockersRising.length} blocker{health.blockersRising.length === 1 ? "" : "s"} rising.
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/strategy")}>View route</button>
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          {sectionH("Scenario momentum", "Event changes over the last 12 weeks, rolled up into each future through its links. Momentum is relative evidence, not probability.")}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 12 }}>
            {scenarios.map(s => {
              const m = M.momentum(s.id), prog = M.progress(s.id), sps = D.signposts.filter(p => p.scenario === s.id);
              const isT = s.id === ds.target;
              const arrow = m.score >= 2 ? "↑" : m.score <= -2 ? "↓" : "→";
              return (
                <div key={s.id} style={{ border: isT ? "1.5px solid " + s.color : "1px solid #E5E7EB", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: s.color }}/>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{s.name}</span>
                    {isT && <span style={{ ...dcMono, marginLeft: "auto", color: s.color }}>Target</span>}
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    <span style={{ fontSize: 22, fontWeight: 600, fontFamily: "var(--font-mono)", color: "#1E1B2E" }}>{arrow}</span>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{m.label}</span>
                  </div>
                  <div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 3 }}>
                      {D.phases.map((p, i) => <span key={p} title={p} style={{ height: 5, borderRadius: 2, background: i < prog ? s.color : "#F3F4F6" }}/>)}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 4 }}>Storyline: {prog ? D.phases[prog - 1] + " reached" : "no phase complete yet"}</div>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#6B7280" }}>Signposts: {sps.filter(p => p.state === "hit").length} hit · {sps.filter(p => p.state === "approaching").length} approaching · {sps.length} total</div>
                  <div style={{ borderTop: "1px solid #F3F4F6", paddingTop: 8, display: "flex", flexDirection: "column", gap: 5 }}>
                    {m.contrib.slice(0, 2).map(c => (
                      <div key={c.t.evId} style={{ display: "grid", gridTemplateColumns: "14px 1fr", gap: 4, fontSize: 12, color: "#374151", lineHeight: 1.4 }}>
                        <span style={{ fontFamily: "var(--font-mono)", color: c.score > 0 ? "#B45309" : "#1D4ED8" }}>{c.score > 0 ? "+" : "−"}</span><span>{c.t.title}</span>
                      </div>))}
                    {!m.contrib.length && <div style={{ fontSize: 12, color: "#9CA3AF" }}>No supporting event moved.</div>}
                  </div>
                </div>);
            })}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,420px),1fr))", gap: 16, alignItems: "start" }}>
          <div className="card" style={{ padding: 20, gridColumn: "span 1" }}>
            {sectionH("Tracked events", "Likelihood re-scored daily against the news. Every change cites its source.",
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {["All", "Changed", "Helps target", "Works against"].map(f => <button key={f} onClick={() => setFilter(f)} className={"btn btn-sm " + (filter === f ? "btn-primary" : "btn-ghost")} style={{ padding: "4px 10px" }}>{f}</button>)}
              </div>)}
            <div style={{ display: "flex", flexDirection: "column" }}>
              {rows.map(t => {
                const last = t.hist[t.hist.length - 1], d = M.delta(t), good = helps(t) ? d > 0 : d < 0;
                return (
                  <div key={t.evId} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "6px 14px", padding: "12px 0", borderTop: "1px solid #F3F4F6" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13.5, fontWeight: 500, color: "#1E1B2E" }}>{t.title}</span>
                        {d !== 0 && last < 4 && <span style={{ fontSize: 11, fontWeight: 600, color: good ? "#047857" : "#B91C1C" }}>{good ? "good for target" : "bad for target"}</span>}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#9CA3AF", marginTop: 2 }}>{t.force} → {t.pole} · {D.phases[t.phase]}</div>
                      {t.change && <div style={{ fontSize: 12, color: "#4B5563", marginTop: 6, lineHeight: 1.45 }}>“{t.change.cite}” <span style={{ color: "#9CA3AF" }}>{t.change.source}, {t.change.date}</span></div>}
                      <div style={{ marginTop: 7 }}><DcScenarioDots ids={t.supports} target={ds.target}/></div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                      <DcTrend t={t}/>
                      <DcSpark hist={t.hist} color={d === 0 ? "#9CA3AF" : good ? "#10B981" : "#EF4444"}/>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "#374151" }}>{d ? M.lvl(t.hist[0]) + " → " : ""}{M.lvl(last)}</span>
                    </div>
                  </div>);
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card" style={{ padding: 20 }}>
              {sectionH("Recommended actions", "Created when a threshold is crossed. Accepting one updates your route in Strategy.")}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {pending.slice(0, 3).map(a => <DcActionCard key={a.id} a={a} status="pending" onAct={window.dcAct} compact/>)}
                {!pending.length && <div style={{ fontSize: 13, color: "#6B7280" }}>All actions handled.</div>}
                {pending.length > 3 && <button className="btn btn-ghost btn-sm" onClick={() => navigate("/app/strategy")}>+{pending.length - 3} more in Strategy</button>}
              </div>
            </div>

            <div className="card" style={{ padding: 20 }}>
              {sectionH("New events found", "Developments not yet in your project. Nothing joins until you confirm it.")}
              {unfit.length >= 2 && (
                <div style={{ background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 10, padding: 12, marginBottom: 10 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: "#92400E" }}>Your frame may be missing something</div>
                  <div style={{ fontSize: 12.5, color: "#78350F", lineHeight: 1.5, marginTop: 3 }}>{unfit.length} new events fit no existing force, and both point at sovereign compute. Add the force, then check in the Matrix whether it should become an axis.</div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                    <button className="btn btn-ghost btn-sm" style={{ background: "#fff" }} onClick={() => navigate("/app/signals")}>Add force</button>
                    <button className="btn btn-ghost btn-sm" style={{ background: "#fff" }} onClick={() => navigate("/app/matrix")}>Review axes</button>
                  </div>
                </div>)}
              <div style={{ display: "flex", flexDirection: "column" }}>
                {D.inbox.map(n => {
                  const st = ds.inbox[n.id];
                  const setSt = (v) => set(s => ({ inbox: Object.assign({}, s.inbox, { [n.id]: v }) }));
                  return (
                    <div key={n.id} style={{ padding: "10px 0", borderTop: "1px solid #F3F4F6", display: "flex", flexDirection: "column", gap: 6, opacity: st === "rejected" ? .5 : 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.4 }}>{n.title}</div>
                      <div style={{ fontSize: 11.5, color: "#9CA3AF" }}>{n.source} · {n.time} ago · {n.likelihood}</div>
                      {n.fits ? <>
                        <div style={{ fontSize: 12, color: "#374151" }}>Proposed: {n.force} → {n.pole}</div>
                        <DcScenarioDots ids={n.supports} target={ds.target}/>
                      </> : <div style={{ fontSize: 12, color: "#92400E" }}>Fits no force. {n.proposal}</div>}
                      {st === "pending" ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          {n.fits ? <button className="btn btn-soft btn-sm" onClick={() => setSt("confirmed")}>Confirm</button> : <button className="btn btn-soft btn-sm" onClick={() => { setSt("sent"); navigate("/app/signals"); }}>Send to Signals</button>}
                          <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => setSt("rejected")}>Reject</button>
                        </div>
                      ) : <div style={{ fontSize: 12, color: "#6B7280", display: "flex", justifyContent: "space-between" }}>{st === "confirmed" ? "Added to project and tracked" : st === "sent" ? "Sent to Signals" : "Rejected"}<button className="btn btn-ghost btn-sm" style={{ border: "none", padding: "0 6px" }} onClick={() => setSt("pending")}>Undo</button></div>}
                    </div>);
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
      {briefing && <DcBriefing onClose={() => setBriefing(false)}/>}
    </div>
  );
}

window.PageMonitoring = PageMonitoring;
