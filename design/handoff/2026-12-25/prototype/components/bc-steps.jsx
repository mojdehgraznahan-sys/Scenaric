// Backcast flow — steps 1–3: Scenarios, Postcards, Walk back
const bcUi = {
  mono: { fontFamily: "var(--font-mono)", fontSize: 10.5, letterSpacing: ".07em", textTransform: "uppercase" },
  muted: { fontSize: 12.5, color: "#6B7280", lineHeight: 1.5 },
  chip: { fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "#F3F4F6", color: "#374151", whiteSpace: "nowrap" },
};
const BC_DESIR = [["want", "We want this", "#047857", "#ECFDF5"], ["live", "Could live with it", "#374151", "#F3F4F6"], ["avoid", "Must avoid", "#B91C1C", "#FEF2F2"]];

function BcSeg({ value, options, onChange, small }) {
  return (
    <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, padding: 3, background: "#F3F4F6", borderRadius: 9 }}>
      {options.map(([id, label, fg, bg]) => (
        <button key={id} onClick={() => onChange(id)} style={{ border: "none", borderRadius: 7, padding: small ? "4px 9px" : "6px 11px", fontSize: small ? 11.5 : 12.5, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", background: value === id ? (bg || "#fff") : "transparent", color: value === id ? (fg || "#1E1B2E") : "#6B7280", boxShadow: value === id ? "0 0 0 1px rgba(0,0,0,.06), 0 1px 2px rgba(0,0,0,.06)" : "none" }}>{label}</button>
      ))}
    </div>
  );
}

function BcScTabs({ scs, value, onChange, extra }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {extra}
      {scs.map(s => (
        <button key={s.id} onClick={() => onChange(s.id)} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 12px", borderRadius: 9, border: "1px solid " + (value === s.id ? s.color : "#E5E7EB"), background: value === s.id ? "#fff" : "#FAFAFA", fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", color: "#1E1B2E" }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: s.color }}></span>{s.name}
        </button>
      ))}
    </div>
  );
}

function BcScenarios({ st, set, Y, scs }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={bcUi.muted}>Your four scenarios, built from the two critical uncertainties on the Matrix. All four must stay plausible by {Y}. Mark how each one would land for you. That sets the default response to every event on its path.</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12 }}>
        {scs.map(s => (
          <div key={s.id} className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, borderTop: "3px solid " + s.color }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{s.name}</div>
              <div style={{ ...bcUi.mono, color: "#9CA3AF", marginTop: 3 }}>{s.tagline}</div>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.55, color: "#374151", textWrap: "pretty", flex: 1 }}>{s.summary}</div>
            <BcSeg small value={st.desir[s.id]} options={BC_DESIR} onChange={v => set({ desir: { ...st.desir, [s.id]: v } })}></BcSeg>
          </div>
        ))}
      </div>
    </div>
  );
}

function BcPostcards({ st, set, Y, S, scs, company }) {
  const [sc, setSc] = React.useState(scs[0].id);
  const [edit, setEdit] = React.useState(false);
  const s = scs.find(x => x.id === sc);
  const pc = st.postcards[sc];
  const F = (k) => BC.fmt(pc[k], Y, S);
  const upd = (k, v) => set({ postcards: { ...st.postcards, [sc]: { ...pc, [k]: v } } });
  const field = (k, rows) => <textarea className="input textarea" rows={rows} value={pc[k]} onChange={e => upd(k, e.target.value)} style={{ minHeight: rows * 22 }}></textarea>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={bcUi.muted}>Travel to {Y} and write from inside each future, in the present tense. Say what the world looks like, not how it got there. You'll walk back in the next step.</div>
      <BcScTabs scs={scs} value={sc} onChange={v => { setSc(v); setEdit(false); }}></BcScTabs>
      <div className="card" style={{ padding: 0, overflow: "hidden", maxWidth: 820 }}>
        <div style={{ padding: "26px 28px 22px", background: "linear-gradient(0deg,#fff,#FFFBF5)", borderBottom: "1px solid #F3F4F6", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ ...bcUi.mono, color: s.color, fontWeight: 600 }}>Postcard from {Y} · {s.name}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setEdit(!edit)}>{edit ? "Done" : "Edit"}</button>
          </div>
          {edit ? field("headline", 1) : <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15, textWrap: "balance" }}>{F("headline")}</div>}
          {edit ? <>{field("story", 5)}<span style={{ fontSize: 11.5, color: "#9CA3AF" }}>Type {"{Y}"} for the destination year. It follows your onboarding horizon.</span></> : <div style={{ fontSize: 15, lineHeight: 1.65, color: "#1E1B2E", textWrap: "pretty" }}>{F("story")}</div>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))" }}>
          {[["day", "A day in " + Y], ["us", "Where " + company + " stands"]].map(([k, l], i) => (
            <div key={k} style={{ padding: "16px 28px 20px", borderLeft: i ? "1px solid #F3F4F6" : "none", display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ ...bcUi.mono, color: "#9CA3AF" }}>{l}</span>
              {edit ? field(k, 3) : <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "#374151", textWrap: "pretty" }}>{F(k)}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BcEventForm({ init, years, onSave, onCancel, S, Y }) {
  const [f, setF] = React.useState(init);
  const yr = BC.yearOf(f.t, S, Y);
  const ok = f.title.trim().length > 3;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, background: "#FAFAFA", border: "1px solid #E5E7EB", borderRadius: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr)", gap: 8 }}>
        <select className="input" value={yr} onChange={e => setF({ ...f, t: (+e.target.value - S) / (Y - S) })}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <input className="input" value={f.title} placeholder="What happened?" onChange={e => setF({ ...f, title: e.target.value })}></input>
      </div>
      <input className="input" value={f.why} placeholder="Why it had to happen before the next step" onChange={e => setF({ ...f, why: e.target.value })}></input>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8 }}>
        <input className="input" value={f.forces.join(", ")} placeholder="Forces, comma separated" onChange={e => setF({ ...f, forces: e.target.value.split(",").map(x => x.trim()).filter(Boolean) })}></input>
        <input className="input" value={f.indicator} placeholder="Early indicator to watch" onChange={e => setF({ ...f, indicator: e.target.value })}></input>
        <input className="input" value={f.threshold} placeholder="Counts as happened when…" onChange={e => setF({ ...f, threshold: e.target.value })}></input>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button className="btn btn-primary btn-sm" disabled={!ok} onClick={() => onSave(f)}>Save event</button>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function BcWalkBack({ st, set, Y, S, scs }) {
  const [sc, setSc] = React.useState(scs[0].id);
  const [dir, setDir] = React.useState("back");
  const [editing, setEditing] = React.useState(null);
  const s = scs.find(x => x.id === sc);
  const years = []; for (let y = S + 1; y <= Y; y++) years.push(y);
  let evs = st.events.filter(e => e.sc === sc).sort((a, b) => b.t - a.t);
  if (dir === "fwd") evs = evs.reverse();
  const save = (f) => {
    const exists = st.events.some(e => e.id === f.id);
    set({ events: exists ? st.events.map(e => e.id === f.id ? f : e) : [...st.events, f] });
    setEditing(null);
  };
  const del = (id) => set({ events: st.events.filter(e => e.id !== id) });
  const pc = st.postcards[sc];
  const endNode = (
    <div style={{ display: "flex", gap: 14 }} key="end">
      <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 15, fontWeight: 700, color: s.color }}>{Y}</div>
      <div style={{ width: 14, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 14, height: 14, borderRadius: 99, background: s.color, marginTop: 3 }}></span></div>
      <div style={{ padding: "0 0 22px", minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{BC.fmt(pc.headline, Y, S)}</div>
        <div style={{ ...bcUi.muted, marginTop: 2 }}>The postcard. {dir === "back" ? "What had to happen first?" : "Where this path ends."}</div>
      </div>
    </div>
  );
  const nowNode = (
    <div style={{ display: "flex", gap: 14 }} key="now">
      <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 15, fontWeight: 700, color: "#1E1B2E" }}>Now</div>
      <div style={{ width: 14, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: "#1E1B2E", marginTop: 3 }}></span></div>
      <div style={{ padding: "0 0 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{S}: where you are today</div>
        <div style={{ ...bcUi.muted, marginTop: 2 }}>{dir === "back" ? "Each event above becomes a signpost to track." : "Read up the path to the postcard."}</div>
      </div>
    </div>
  );
  const nodes = evs.map((e, i) => editing === e.id
    ? <div key={e.id} style={{ paddingLeft: 82, paddingBottom: 16 }}><BcEventForm init={e} years={years} S={S} Y={Y} onSave={save} onCancel={() => setEditing(null)}></BcEventForm></div>
    : (
      <div key={e.id} style={{ display: "flex", gap: 14 }} className="bc-node">
        <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 13, fontWeight: 600, color: "#374151", paddingTop: 1 }}>{BC.yearOf(e.t, S, Y)}</div>
        <div style={{ width: 14, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 10, height: 10, borderRadius: 99, border: "2px solid " + s.color, background: "#fff", marginTop: 4 }}></span></div>
        <div style={{ padding: "0 0 20px", minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", justifyContent: "space-between" }}>
            <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, textWrap: "pretty" }}>{e.title}</div>
            <div className="bc-node-act" style={{ display: "flex", gap: 2, flexShrink: 0 }}>
              <button className="btn btn-ghost btn-sm" style={{ border: "none", padding: "3px 7px" }} onClick={() => setEditing(e.id)}>Edit</button>
              <button className="btn btn-ghost btn-sm" style={{ border: "none", padding: "3px 7px", color: "#9CA3AF" }} onClick={() => del(e.id)}>Remove</button>
            </div>
          </div>
          {e.why && <div style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.5 }}><span style={{ color: "#9CA3AF" }}>{dir === "back" ? "Had to come first: " : "Why it matters: "}</span>{e.why}</div>}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>{e.forces.map(f => <span key={f} style={bcUi.chip}>{f}</span>)}</div>
        </div>
      </div>
    ));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={bcUi.muted}>Stand in {Y} and walk back to today. Name the events that had to happen, in order, for this future to arrive, and the forces behind each one.</div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <BcScTabs scs={scs} value={sc} onChange={v => { setSc(v); setEditing(null); }}></BcScTabs>
        <BcSeg small value={dir} onChange={setDir} options={[["back", "Walk back " + Y + " → now"], ["fwd", "Read forward"]]}></BcSeg>
      </div>
      <div className="card" style={{ padding: "22px 20px 6px", maxWidth: 820, position: "relative" }}>
        <div style={{ position: "absolute", left: 20 + 54 + 14 + 6, top: 30, bottom: 34, width: 2, background: "linear-gradient(" + s.color + "," + s.color + "33)" }}></div>
        <div style={{ position: "relative" }}>
          {dir === "back" ? [endNode, ...nodes, nowNode] : [nowNode, ...nodes, endNode]}
        </div>
      </div>
      <div style={{ maxWidth: 820 }}>
        {editing === "new"
          ? <BcEventForm init={{ id: "e" + Date.now(), sc, t: 0.5, title: "", why: "", forces: [], indicator: "", threshold: "", influence: "some", move: "" }} years={years} S={S} Y={Y} onSave={save} onCancel={() => setEditing(null)}></BcEventForm>
          : <button className="btn btn-ghost btn-sm" onClick={() => setEditing("new")}>+ Add event to this path</button>}
      </div>
    </div>
  );
}

Object.assign(window, { BcScenarios, BcPostcards, BcWalkBack, BcSeg, BcScTabs, bcUi, BC_DESIR });
