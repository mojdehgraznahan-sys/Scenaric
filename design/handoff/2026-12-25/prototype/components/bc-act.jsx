// Backcast flow — steps 4–5: Respond (stances + initiatives), Monitor (signposts)
const BC_STANCES = [
  ["promote", "Make it happen", "#047857", "#ECFDF5"],
  ["prevent", "Prevent it", "#B91C1C", "#FEF2F2"],
  ["prepare", "Prepare", "#92400E", "#FFFBEB"],
  ["watch", "Watch", "#374151", "#fff"],
];
const BC_STANCE_HINT = {
  promote: "This event leads to a future you want. Push it forward.",
  prevent: "This event leads to a future you must avoid. Block or delay it.",
  prepare: "You can't move this event. Have a response ready for when it fires.",
  watch: "Tracked as a signpost only. No initiative.",
};
const BC_STATUS = { none: ["Not yet", "#6B7280", "#F3F4F6"], approaching: ["Approaching", "#92400E", "#FEF3C7"], fired: ["Happened", "#B91C1C", "#FEE2E2"] };

function bcStanceOf(st, e) { return (st.stances[e.id] && st.stances[e.id].stance) || BC.defaultStance(e, st.desir); }
function bcInitOf(st, e) { const x = st.stances[e.id] || {}; return { name: x.name !== undefined ? x.name : e.move, owner: x.owner || "" }; }

function BcRespond({ st, set, Y, S, scs }) {
  const [sc, setSc] = React.useState("all");
  const evs = st.events.filter(e => sc === "all" || e.sc === sc).sort((a, b) => ((b.L || 0) * (b.I || 0)) - ((a.L || 0) * (a.I || 0)) || a.t - b.t);
  const patch = (id, p) => set({ stances: { ...st.stances, [id]: { ...(st.stances[id] || {}), ...p } } });
  const counts = BC_STANCES.map(([id]) => st.events.filter(e => bcStanceOf(st, e) === id).length);
  const missing = st.events.filter(e => { const s = bcStanceOf(st, e); return s !== "watch" && !bcInitOf(st, e).name.trim(); }).length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={bcUi.muted}>Decide what to do about every event on every path. Defaults come from how you rated each scenario and how much you can influence the event. Change any of them.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {BC_STANCES.map(([id, l, fg, bg], i) => (
          <div key={id} style={{ padding: "8px 12px", borderRadius: 9, background: bg, border: "1px solid rgba(0,0,0,.06)", display: "flex", gap: 8, alignItems: "baseline" }}>
            <span style={{ fontSize: 18, fontWeight: 700, color: fg }}>{counts[i]}</span><span style={{ fontSize: 12.5, color: fg }}>{l}</span>
          </div>
        ))}
        {missing > 0 && <div style={{ padding: "8px 12px", fontSize: 12.5, color: "#B45309", alignSelf: "center" }}>{missing} {missing === 1 ? "needs" : "need"} an initiative</div>}
      </div>
      <BcScTabs scs={scs} value={sc} onChange={setSc} extra={<button onClick={() => setSc("all")} style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid " + (sc === "all" ? "#1E1B2E" : "#E5E7EB"), background: sc === "all" ? "#fff" : "#FAFAFA", fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer" }}>All paths</button>}></BcScTabs>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {evs.map(e => {
          const s = scs.find(x => x.id === e.sc), stance = bcStanceOf(st, e), ini = bcInitOf(st, e);
          const isDefault = !(st.stances[e.id] && st.stances[e.id].stance);
          return (
            <div key={e.id} className="card" style={{ padding: 14, display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.15fr)", gap: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>{BC.yearOf(e.t, S, Y)}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "#6B7280" }}><span style={{ width: 7, height: 7, borderRadius: 99, background: s.color }}></span>{s.name}</span>
                  <span style={{ ...bcUi.chip, background: "transparent", border: "1px solid #E5E7EB", color: "#6B7280" }}>Influence: {e.influence}</span>
                  {e.L && e.I ? <span style={{ ...bcUi.chip, fontWeight: 600, background: e.L * e.I >= 15 ? "#FEF2F2" : e.L * e.I >= 8 ? "#FFFBEB" : "#F3F4F6", color: e.L * e.I >= 15 ? "#B91C1C" : e.L * e.I >= 8 ? "#92400E" : "#374151" }}>Priority {e.L * e.I}</span> : null}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, textWrap: "pretty" }}>{e.title}</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Leads to <b style={{ fontWeight: 600, color: "#374151" }}>{s.name}</b>, which you marked <b style={{ fontWeight: 600, color: "#374151" }}>{BC_DESIR.find(d => d[0] === st.desir[e.sc])[1].toLowerCase()}</b>.</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <BcSeg small value={stance} options={BC_STANCES} onChange={v => patch(e.id, { stance: v })}></BcSeg>
                  {isDefault && <span style={{ fontSize: 11, color: "#9CA3AF" }}>suggested</span>}
                </div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>{BC_STANCE_HINT[stance]}</div>
                {stance !== "watch" && (
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 130px", gap: 6 }}>
                    <input className="input" value={ini.name} placeholder={stance === "prepare" ? "Contingency, ready to trigger" : "Initiative or project"} onChange={ev => patch(e.id, { name: ev.target.value })} style={!ini.name.trim() ? { borderColor: "#FCD34D" } : null}></input>
                    <input className="input" value={ini.owner} placeholder="Owner" onChange={ev => patch(e.id, { owner: ev.target.value })}></input>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BcMonitor({ st, set, Y, S, scs }) {
  const statusOf = (e) => st.status[e.id] || "none";
  const score = (scId) => { const evs = st.events.filter(e => e.sc === scId); const v = evs.reduce((n, e) => n + (statusOf(e) === "fired" ? 1 : statusOf(e) === "approaching" ? 0.4 : 0), 0); return { v, n: evs.length, fired: evs.filter(e => statusOf(e) === "fired").length, appr: evs.filter(e => statusOf(e) === "approaching").length }; };
  const scores = scs.map(s => ({ s, ...score(s.id) }));
  const max = Math.max(1, ...scores.map(x => x.v));
  const lead = [...scores].sort((a, b) => b.v - a.v)[0];
  const simulate = () => {
    const pool = st.events.filter(e => statusOf(e) !== "fired");
    if (!pool.length) return;
    const e = pool.sort((a, b) => a.t - b.t)[Math.floor(Math.random() * Math.min(4, pool.length))];
    const next = statusOf(e) === "none" ? "approaching" : "fired";
    set({ status: { ...st.status, [e.id]: next }, feed: [{ id: Date.now(), ev: e.id, to: next, n: (st.feed[0] ? st.feed[0].n : 0) + 1 }, ...st.feed].slice(0, 8) });
  };
  const setStatus = (id, v) => set({ status: { ...st.status, [id]: v } });
  const rows = [...st.events].sort((a, b) => ({ fired: 0, approaching: 1, none: 2 }[statusOf(a)] - { fired: 0, approaching: 1, none: 2 }[statusOf(b)]) || a.t - b.t);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ ...bcUi.muted, maxWidth: 640 }}>Every walk-back event is now a signpost. When one approaches or happens, the path it belongs to gains ground, and its initiative is flagged.</div>
        <button className="btn btn-primary btn-sm" onClick={simulate}>Simulate next month</button>
      </div>
      <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Which path is unfolding?</span>
          <span style={{ fontSize: 12, color: "#6B7280" }}>Leading: <b style={{ color: lead.s.color }}>{lead.s.name}</b>. Momentum is relative, not a probability.</span>
        </div>
        {scores.map(({ s, v, n, fired, appr }) => (
          <div key={s.id} style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr) 150px", gap: 12, alignItems: "center" }}>
            <span style={{ fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 7 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: s.color }}></span>{s.name}</span>
            <div style={{ height: 8, borderRadius: 99, background: "#F3F4F6", overflow: "hidden" }}><div style={{ width: (v / max * 100) + "%", height: "100%", background: s.color, borderRadius: 99, transition: "width .4s" }}></div></div>
            <span style={{ fontSize: 12, color: "#6B7280", textAlign: "right" }}>{fired} happened · {appr} approaching · {n} total</span>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 280px", gap: 14, alignItems: "start" }} className="bc-mon-grid">
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {rows.map((e, i) => {
            const s = scs.find(x => x.id === e.sc), stt = statusOf(e), [sl, sf, sb] = BC_STATUS[stt];
            const stance = bcStanceOf(st, e), ini = bcInitOf(st, e), sd = BC_STANCES.find(x => x[0] === stance);
            const alert = stt !== "none" && stance !== "watch";
            return (
              <div key={e.id} style={{ padding: "12px 14px", borderTop: i ? "1px solid #F3F4F6" : "none", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, background: stt === "fired" ? "#FFFBFB" : "#fff" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                    <span style={{ width: 7, height: 7, borderRadius: 99, background: s.color }}></span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35 }}>{e.title}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#6B7280" }}>Watch: {e.indicator || "No indicator set"} · Happened when: {e.threshold || "not defined"} · Expected {BC.yearOf(e.t, S, Y)}</div>
                  <div style={{ fontSize: 12, color: alert ? sd[2] : "#9CA3AF", fontWeight: alert ? 500 : 400 }}>{stance === "watch" ? "Watch only" : sd[1] + ": " + (ini.name || "no initiative yet")}{ini.owner ? " · " + ini.owner : ""}{alert ? (stance === "prepare" ? ". Trigger the contingency." : stance === "prevent" ? ". Escalate now." : ". Keep pushing.") : ""}</div>
                </div>
                <select value={stt} onChange={ev => setStatus(e.id, ev.target.value)} style={{ alignSelf: "start", border: "none", borderRadius: 999, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", background: sb, color: sf, cursor: "pointer" }}>
                  {Object.entries(BC_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
            );
          })}
        </div>
        <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Latest changes</span>
          {!st.feed.length && <span style={bcUi.muted}>Nothing new yet. Use "Simulate next month" to see signposts move.</span>}
          {st.feed.map(f => { const e = st.events.find(x => x.id === f.ev); if (!e) return null; const s = scs.find(x => x.id === e.sc); return (
            <div key={f.id} style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 8, borderTop: "1px solid #F3F4F6" }}>
              <span style={{ ...bcUi.mono, fontSize: 9.5, color: "#9CA3AF" }}>Month +{f.n} · {BC_STATUS[f.to][0]}</span>
              <span style={{ fontSize: 12.5, lineHeight: 1.4 }}>{e.title}</span>
              <span style={{ fontSize: 11.5, color: s.color }}>Toward {s.name}</span>
            </div>); })}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { BcRespond, BcMonitor });
