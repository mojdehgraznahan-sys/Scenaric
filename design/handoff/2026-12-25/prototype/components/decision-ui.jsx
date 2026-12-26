// Shared UI for Monitoring + Strategy: likelihood spark, scenario chips, action cards, executive briefing.
const dcMono = { fontFamily: "var(--font-mono)", fontSize: 10.5, letterSpacing: ".06em", textTransform: "uppercase", color: "#9CA3AF" };
const dcScen = (id) => (window.FM_DATA.scenarios || []).find(s => s.id === id);
const dcEvent = (id) => window.FM_DECISIONS.tracked.find(t => t.evId === id);

function DcSpark({ hist, color }) {
  const w = 84, h = 22, step = w / (hist.length - 1);
  const y = (v) => h - 2 - (v / 4) * (h - 4);
  let d = `M0 ${y(hist[0])}`;
  hist.forEach((v, i) => { if (i) d += ` H${i * step} V${y(v)}`; });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
      {[1, 2, 3].map(l => <line key={l} x1="0" x2={w} y1={y(l)} y2={y(l)} stroke="#F3F4F6"/>)}
      <path d={d} fill="none" stroke={color} strokeWidth="1.6"/>
      <circle cx={w - 1.5} cy={y(hist[hist.length - 1])} r="2.2" fill={color}/>
    </svg>
  );
}

function DcTrend({ t }) {
  const M = window.DecisionModel, d = M.delta(t), last = t.hist[t.hist.length - 1];
  const occurredNow = last === 4 && t.hist[0] < 4;
  const tone = occurredNow ? { fg: "#1E1B2E", bg: "#F3F4F6", txt: "Occurred" } : d > 0 ? { fg: "#B45309", bg: "#FFFBEB", txt: "Rising" } : d < 0 ? { fg: "#1D4ED8", bg: "#EFF6FF", txt: "Falling" } : { fg: "#6B7280", bg: "#F9FAFB", txt: last === 4 ? "Occurred" : "Stable" };
  return <span className="badge" style={{ background: tone.bg, color: tone.fg, fontSize: 10 }}>{tone.txt}</span>;
}

function DcScenarioDots({ ids, target }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {ids.map(id => { const s = dcScen(id); if (!s) return null; return (
        <span key={id} title={s.name} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "#374151", padding: "2px 6px", borderRadius: 999, border: "1px solid " + (id === target ? s.color : "#E5E7EB"), background: id === target ? "#fff" : "#FAFAFA", fontWeight: id === target ? 600 : 400 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: s.color }}/>{s.name}
        </span>); })}
    </div>
  );
}

const dcUrg = { Urgent: "badge-high", High: "badge-mid", Medium: "badge-low" };

function DcActionCard({ a, status, onAct, compact }) {
  const sc = a.scenario ? dcScen(a.scenario) : null;
  const ev = dcEvent(a.evidence) || window.FM_DECISIONS.inbox.find(n => n.id === a.evidence);
  const done = status !== "pending";
  return (
    <div style={{ border: "1px solid #E5E7EB", borderRadius: 10, padding: 14, background: done ? "#FAFAFA" : "#fff", display: "flex", flexDirection: "column", gap: 8, opacity: status === "dismissed" ? .6 : 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <span className={"badge " + dcUrg[a.urgency]} style={{ fontSize: 10 }}>{a.urgency}</span>
        <span style={dcMono}>{a.trigger}</span>
        <span style={{ ...dcMono, marginLeft: "auto" }}>For {a.audience}</span>
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E", lineHeight: 1.35 }}>{a.title}</div>
      {!compact && <div style={{ fontSize: 12.5, color: "#4B5563", lineHeight: 1.55 }}>{a.body}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11.5, color: "#6B7280" }}>
        {sc && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: 999, background: sc.color }}/>{sc.name}</span>}
        {ev && <span>· Evidence: {ev.title}</span>}
      </div>
      {onAct && (done ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: "#6B7280" }}>
          <span>{status === "accepted" ? "Accepted · added to route" : status === "deferred" ? "Deferred to next review" : "Dismissed"}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => onAct(a, "pending")}>Undo</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn btn-primary btn-sm" onClick={() => onAct(a, "accepted")}>Accept</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onAct(a, "deferred")}>Defer</button>
          <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => onAct(a, "dismissed")}>Dismiss</button>
        </div>
      ))}
    </div>
  );
}

function DcBriefing({ onClose }) {
  const D = window.FM_DECISIONS, M = window.DecisionModel, store = window.FM.useStore();
  const [ds] = window.useDecisions();
  const [aud, setAud] = React.useState("CEO");
  const [sent, setSent] = React.useState(false);
  const target = dcScen(ds.target), h = M.health(ds.target);
  const movers = D.tracked.filter(t => t.change && M.delta(t) !== 0).sort((a, b) => Math.abs(M.delta(b) * b.impact) - Math.abs(M.delta(a) * a.impact));
  const decisions = D.actions.filter(a => ds.actions[a.id] === "pending" && (aud === "CSO" || a.audience === "CEO"));
  const H = ({ children }) => <div style={{ ...dcMono, margin: "20px 0 8px", color: "#6B7280" }}>{children}</div>;
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 100, display: "flex", justifyContent: "center", padding: "32px 20px", overflowY: "auto" }}>
      <div onClick={e => e.stopPropagation()} className="card slide-up" style={{ maxWidth: 720, width: "100%", padding: 0, alignSelf: "flex-start" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", borderBottom: "1px solid #E5E7EB", flexWrap: "wrap" }}>
          <div style={{ display: "flex", border: "1px solid #E5E7EB", borderRadius: 8, overflow: "hidden" }}>
            {["CEO", "CSO"].map(x => <button key={x} onClick={() => setAud(x)} style={{ border: "none", padding: "6px 12px", fontSize: 12.5, fontWeight: 500, cursor: "pointer", background: aud === x ? "#1E1B2E" : "#fff", color: aud === x ? "#fff" : "#374151" }}>{x} brief</button>)}
          </div>
          <span style={{ fontSize: 12, color: "#9CA3AF" }}>Auto-sent Mondays 07:00 · and when a signpost fires</span>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setSent(true)}>{sent ? <><Icons.Check size={12}/> Sent</> : "Send now"}</button>
          <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6B7280" }}><Icons.X size={16}/></button>
        </div>
        <div style={{ padding: "24px 28px 28px" }}>
          <div style={dcMono}>{store.project.name} · Week of Sep 28 – Oct 4, 2026</div>
          <h2 style={{ margin: "6px 0 8px", fontSize: 22, fontWeight: 600, letterSpacing: "-0.015em", lineHeight: 1.25, textWrap: "pretty" }}>
            Route to {target.name} is {h.label.toLowerCase()}.
          </h2>
          {(h.weakening[0] || h.blockersRising[0]) && <div style={{ fontSize: 13.5, color: "#374151", lineHeight: 1.6, marginBottom: 4 }}>
            {h.weakening[0] && <div><b>Weakened:</b> {h.weakening[0].title}</div>}
            {h.blockersRising[0] && <div><b>Gaining against you:</b> {h.blockersRising[0].title}</div>}
          </div>}
          <div style={{ fontSize: 13.5, color: "#4B5563", lineHeight: 1.6 }}>Evidence is building fastest toward {[...window.FM_DATA.scenarios].sort((a, b) => M.momentum(b.id).score - M.momentum(a.id).score)[0].name}. {decisions.length} decision{decisions.length === 1 ? "" : "s"} below.</div>
          <H>Decisions needed</H>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {decisions.length ? decisions.map(a => (
              <div key={a.id} style={{ display: "grid", gridTemplateColumns: "70px 1fr", gap: 10, fontSize: 13.5, lineHeight: 1.5 }}>
                <span className={"badge " + dcUrg[a.urgency]} style={{ fontSize: 10, alignSelf: "start", justifySelf: "start" }}>{a.urgency}</span>
                <div><b>{a.title}.</b> <span style={{ color: "#4B5563" }}>{a.body}</span></div>
              </div>)) : <div style={{ fontSize: 13, color: "#6B7280" }}>Nothing pending. All recommendations have been handled in Strategy.</div>}
          </div>
          <H>What moved</H>
          {movers.slice(0, aud === "CEO" ? 3 : 6).map(t => (
            <div key={t.evId} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, padding: "8px 0", borderTop: "1px solid #F3F4F6", fontSize: 13 }}>
              <div><div style={{ fontWeight: 500 }}>{t.title}</div><div style={{ color: "#6B7280", fontSize: 12, marginTop: 2 }}>{t.change.cite} <i>({t.change.source}, {t.change.date})</i></div></div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "#374151", whiteSpace: "nowrap" }}>{M.lvl(t.hist[0])} → {M.lvl(t.hist[t.hist.length - 1])}</div>
            </div>))}
          <H>Scenario momentum</H>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
            {window.FM_DATA.scenarios.map(s => { const m = M.momentum(s.id); return (
              <div key={s.id} style={{ border: "1px solid " + (s.id === ds.target ? s.color : "#E5E7EB"), borderRadius: 8, padding: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: s.color }}/>{s.name}</div>
                <div style={{ fontSize: 12, color: "#6B7280", marginTop: 3 }}>{m.label}{s.id === ds.target ? " · target" : ""}</div>
              </div>); })}
          </div>
          {aud === "CSO" && <>
            <H>Frame health</H>
            <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.55 }}>{D.inbox.filter(n => !n.fits).length} of the last {D.inbox.length} discoveries fit no existing force, and both point at sovereign compute capital. Recommend adding the force and testing it in the Matrix. If it proves high-impact and two-sided, re-axis.</div>
            <H>Pending revision to strategy</H>
            {D.revision.items.map((r, i) => <div key={i} style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 4 }}><b>{r.kind}:</b> {r.text}</div>)}
          </>}
          <div style={{ marginTop: 22, paddingTop: 12, borderTop: "1px solid #E5E7EB", fontSize: 11.5, color: "#9CA3AF", lineHeight: 1.5 }}>Momentum shows the relative evidence for each future. It is not a probability, and all four futures stay plausible. Every claim above cites the event or source behind it.</div>
        </div>
      </div>
    </div>
  );
}

// Accept/defer/dismiss an action card; accepted cards update the route move they point at.
window.dcAct = function (a, status) {
  window.DecisionStore.set(s => {
    const moves = Object.assign({}, s.moves);
    if (a.effect && a.effect.move) { if (status === "accepted") moves[a.effect.move] = a.effect.status; else delete moves[a.effect.move]; }
    return { actions: Object.assign({}, s.actions, { [a.id]: status }), moves };
  });
};

Object.assign(window, { DcSpark, DcTrend, DcScenarioDots, DcActionCard, DcBriefing, dcMono, dcScen, dcEvent });
