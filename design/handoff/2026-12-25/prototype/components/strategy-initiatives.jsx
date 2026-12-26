// Strategy: initiatives the CSO can launch to steer forces toward the target, or prepare for what can't be moved.
const ST_KIND = {
  shape: { label: "Shape", bg: "#ECFDF5", fg: "#065F46", sub: "Internal project. Makes the event happen." },
  influence: { label: "Influence", bg: "#EFF6FF", fg: "#1D4ED8", sub: "Partnership or coalition. Makes it more likely." },
  research: { label: "Research", bg: "#F5F3FF", fg: "#6D28D9", sub: "Study or pilot. Tells you sooner which way it goes." },
  hedge: { label: "Hedge", bg: "#FFFBEB", fg: "#B45309", sub: "Fallback. Protects you if it goes the wrong way." },
};
const ST_CTRL = { shape: "You shape", influence: "You influence", watch: "Outside your control" };
const stLane = (i) => i.kind === "hedge" ? "hedge" : Object.values(i.wind).every(w => w === "helps") ? "noregret" : "shaping";
const stLaneName = { noregret: "No-regret", shaping: "Shaping", hedge: "Hedges" };
const stTargetTitle = (t) => { const e = window.dcEvent(t.ref); return e ? e.title : t.title || t.ref; };

window.inRouteMoves = (ds) => (window.FM_DECISIONS.initiatives || []).filter(i => (ds.initiatives || {})[i.id] === "approved").map(i => ({
  id: "r-" + i.id, lane: stLane(i), when: "Now", title: i.title, status: "active", initiative: true,
  link: { kind: "initiative", label: stTargetTitle(i.targets[0]) },
}));

function StWind({ wind, target }) {
  const sc = window.FM_DATA.scenarios || [];
  const sym = { helps: ["✓", "#047857", "#ECFDF5"], neutral: ["–", "#6B7280", "#F3F4F6"], hurts: ["✕", "#B91C1C", "#FEF2F2"] };
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      {sc.map(s => { const w = sym[wind[s.id] || "neutral"]; return (
        <span key={s.id} title={`${s.name}: ${wind[s.id] || "neutral"}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px 2px 5px", borderRadius: 999, background: w[2], border: s.id === target ? "1px solid " + s.color : "1px solid transparent", fontSize: 11, color: "#374151" }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: s.color }}></span>{s.name.split(" ")[0]}<b style={{ color: w[1], fontWeight: 700 }}>{w[0]}</b>
        </span>); })}
    </div>);
}

function StInitiativeCard({ i, status, target, onSet }) {
  const [open, setOpen] = React.useState(false);
  const k = ST_KIND[i.kind], M = window.DecisionModel;
  const approved = status === "approved", hurtsTarget = i.wind[target.id] === "hurts";
  const row = (label, val) => <div style={{ display: "grid", gridTemplateColumns: "92px minmax(0,1fr)", gap: 8, fontSize: 12, lineHeight: 1.45 }}><span style={{ color: "#9CA3AF" }}>{label}</span><span style={{ color: "#374151" }}>{val}</span></div>;
  return (
    <div style={{ border: "1px solid " + (approved ? "#A7F3D0" : "#E5E7EB"), background: "#fff", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span className="badge" style={{ background: k.bg, color: k.fg, fontSize: 10.5 }}>{k.label}</span>
        <span style={{ fontSize: 11, color: "#6B7280" }}>{i.owner} · {i.cost} · {i.time}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, textWrap: "pretty" }}>{i.title}</div>
        <div style={{ fontSize: 12.5, color: "#4B5563", lineHeight: 1.5, textWrap: "pretty" }}>{i.why}</div>
      </div>
      {i.question && <div style={{ fontSize: 12.5, lineHeight: 1.5, background: "#FAFAF9", borderRadius: 8, padding: "8px 10px" }}><span style={{ ...dcMono, fontSize: 9.5, display: "block", marginBottom: 2 }}>Question to answer</span>{i.question}</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ ...dcMono, fontSize: 9.5 }}>{i.kind === "research" || i.kind === "hedge" ? "Watches" : "Targets"} · {i.force} → {i.pole}</span>
        {i.targets.map(t => { const e = window.dcEvent(t.ref); return (
          <div key={t.ref} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "baseline", fontSize: 12.5, lineHeight: 1.4 }}>
            <span>{stTargetTitle(t)}</span>
            <span style={{ fontSize: 11, color: "#6B7280", whiteSpace: "nowrap" }}>{ST_CTRL[t.control]}{e ? " · " + M.lvl(e.hist[e.hist.length - 1]) : ""}</span>
          </div>); })}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <span style={{ ...dcMono, fontSize: 9.5 }}>In all four futures</span>
        <StWind wind={i.wind} target={target.id}></StWind>
        {hurtsTarget && <span style={{ fontSize: 11.5, color: "#B91C1C" }}>Works against your target future.</span>}
      </div>
      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid #F3F4F6", paddingTop: 10 }}>
          {row("Working if", i.earlySign)}
          {row("Stop if", i.stopIf)}
          {i.informs && row("Informs", i.informs)}
          {row("Evidence", <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>{i.evidence.map((e, n) => <span key={n}><i>"{e.cite}"</i> <span style={{ color: "#9CA3AF" }}>· {e.source}</span></span>)}</span>)}
        </div>)}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
        {approved ? <>
          <span style={{ fontSize: 12, fontWeight: 500, color: "#047857" }}>✓ On route · {stLaneName[stLane(i)]} · Now</span>
          <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => onSet(null)}>Undo</button>
        </> : <>
          <button className="btn btn-primary btn-sm" onClick={() => onSet("approved")}>Add to route</button>
          <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => onSet("dismissed")}>Dismiss</button>
        </>}
        <button className="btn btn-ghost btn-sm" style={{ border: "none", marginLeft: "auto" }} onClick={() => setOpen(o => !o)}>{open ? "Less" : "Details"}</button>
      </div>
    </div>);
}

function StInitiatives({ target, ds, set }) {
  const D = window.FM_DECISIONS, st = ds.initiatives || {};
  const [tab, setTab] = React.useState("all");
  const [more, setMore] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [showDismissed, setShowDismissed] = React.useState(false);
  const rank = { helps: 0, neutral: 1, hurts: 2 };
  const pool = (D.initiatives || []).filter(i => !i.more || more).sort((a, b) => rank[a.wind[target.id]] - rank[b.wind[target.id]]);
  const live = pool.filter(i => st[i.id] !== "dismissed"), dismissed = pool.filter(i => st[i.id] === "dismissed");
  const list = (showDismissed ? pool : live).filter(i => tab === "all" || i.kind === tab);
  const setOne = (id, v) => set(s => { const n = Object.assign({}, s.initiatives); if (v) n[id] = v; else delete n[id]; return { initiatives: n }; });
  const suggest = () => { setBusy(true); setTimeout(() => { setBusy(false); setMore(true); }, 900); };
  const hasMore = (D.initiatives || []).some(i => i.more) && !more;
  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>Initiatives toward {target.name}</div>
          <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 2, maxWidth: 640, textWrap: "pretty" }}>Projects and research you can launch. Each one makes an event your target needs more likely, or prepares you for one you can't move.</div>
        </div>
        <button className="btn btn-ghost btn-sm" disabled={busy || !hasMore} onClick={suggest}><Icons.Sparkle size={12}></Icons.Sparkle> {busy ? "Looking…" : hasMore ? "Suggest more" : "No more for now"}</button>
      </div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 12 }}>
        {[["all", "All"], ...Object.entries(ST_KIND).map(([k, v]) => [k, v.label])].map(([k, l]) => { const n = (showDismissed ? pool : live).filter(i => k === "all" || i.kind === k).length; const on = tab === k; return (
          <button key={k} onClick={() => setTab(k)} title={k === "all" ? "" : ST_KIND[k].sub} style={{ border: "1px solid " + (on ? "#1E1B2E" : "#E5E7EB"), background: on ? "#1E1B2E" : "#fff", color: on ? "#fff" : "#374151", borderRadius: 999, padding: "4px 11px", fontFamily: "inherit", fontSize: 12, fontWeight: 500, cursor: "pointer" }}>{l} · {n}</button>); })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,320px),1fr))", gap: 10 }}>
        {list.map(i => <StInitiativeCard key={i.id} i={i} status={st[i.id]} target={target} onSet={(v) => setOne(i.id, v)}></StInitiativeCard>)}
        {busy && [0, 1].map(n => <div key={n} style={{ border: "1px dashed #E5E7EB", borderRadius: 12, minHeight: 180, background: "#FAFAF9" }}></div>)}
      </div>
      {!list.length && !busy && <div style={{ fontSize: 13, color: "#6B7280" }}>No {tab === "all" ? "" : ST_KIND[tab].label.toLowerCase() + " "}initiatives proposed.</div>}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 12, alignItems: "baseline" }}>
        <span style={{ fontSize: 12, color: "#9CA3AF", maxWidth: 640, textWrap: "pretty" }}>Milestones from initiatives on the route show up in Monitoring tagged Ours. They're counted separately from outside evidence, so the route never looks healthier just because you're busy.</span>
        {dismissed.length > 0 && <button className="btn btn-ghost btn-sm" style={{ border: "none" }} onClick={() => setShowDismissed(v => !v)}>{showDismissed ? "Hide" : "Show"} {dismissed.length} dismissed</button>}
      </div>
    </div>);
}

Object.assign(window, { StInitiatives, StInitiativeCard, ST_KIND });
