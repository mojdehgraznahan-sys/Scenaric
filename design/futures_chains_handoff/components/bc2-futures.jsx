// Backcast v2 — Step 1: AI-generated futures as postcards, ranked by desirability
function bc2Json(txt, arr) {
  const m = String(txt).match(arr ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/);
  if (!m) throw new Error("No JSON in response");
  return JSON.parse(m[0]);
}

function Bc2Desir({ value, onChange }) {
  const cur = BC.DESIR.find(d => d[0] === value);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ ...bcUi.mono, color: "#9CA3AF" }}>Desirability</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: cur ? cur[2] : "#B45309" }}>{cur ? cur[1] : "Not rated"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 3 }}>
        {BC.DESIR.map(([v, l, c]) => (
          <button key={v} title={l} onClick={() => onChange(v)} style={{ height: 26, border: "none", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 600, background: value && v <= value ? (cur ? cur[2] : c) : "#F3F4F6", color: value && v <= value ? "#fff" : "#9CA3AF" }}>{v}</button>
        ))}
      </div>
    </div>
  );
}

function Bc2Generating({ Y, onDone }) {
  const steps = ["Reading " + BC.KB.signals + " signals from " + BC.KB.sources + " sources in your knowledge base", "Ranking driving forces by impact and uncertainty", "Picking the two critical uncertainties: " + BC.AXES.x.name + " and " + BC.AXES.y.name, "Writing four postcards from " + Y];
  const [i, setI] = React.useState(0);
  React.useEffect(() => { if (i >= steps.length) { onDone(); return; } const t = setTimeout(() => setI(i + 1), 750); return () => clearTimeout(t); }, [i]);
  return (
    <div className="card" style={{ padding: "28px 28px", maxWidth: 640, display: "flex", flexDirection: "column", gap: 12 }}>
      <span style={{ ...bcUi.mono, color: "var(--orange-700)" }}>Building your futures</span>
      {steps.map((s, k) => (
        <div key={k} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, color: k < i ? "#1E1B2E" : k === i ? "#1E1B2E" : "#C4C4C4", transition: "color .3s" }}>
          <span style={{ width: 18, height: 18, borderRadius: 99, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: k < i ? "#ECFDF5" : k === i ? "var(--orange)" : "#F3F4F6", color: k < i ? "#047857" : "#fff" }}>{k < i ? "✓" : ""}</span>{s}
        </div>
      ))}
    </div>
  );
}

function Bc2Stamp({ Y, color }) {
  return <div style={{ width: 52, height: 58, flexShrink: 0, border: "2px dashed " + color, borderRadius: 4, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, color }}><span style={{ fontSize: 9, fontFamily: "var(--font-mono)", letterSpacing: ".08em" }}>FROM</span><span style={{ fontSize: 15, fontWeight: 700 }}>{Y}</span></div>;
}

function Bc2Postcard({ s, pc, Y, S, rank, desir, onDesir, onOpen, onRegen, busy }) {
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", opacity: busy ? 0.55 : 1, transition: "opacity .2s" }}>
      <div style={{ height: 4, background: s.color }}></div>
      <div style={{ padding: "16px 18px 14px", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
        <div style={{ display: "flex", gap: 12, justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
              {rank && <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: "#1E1B2E", color: "#fff" }}>#{rank}</span>}
            </div>
            <div style={{ ...bcUi.mono, color: "#9CA3AF", marginTop: 3 }}>{s.tagline}</div>
          </div>
          <Bc2Stamp Y={Y} color={s.color}></Bc2Stamp>
        </div>
        <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-0.015em", lineHeight: 1.2, textWrap: "balance" }}>{BC.fmt(pc.headline, Y, S)}</div>
        <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "#374151", display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden", textWrap: "pretty" }}>{BC.fmt(pc.story, Y, S)}</div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn btn-ghost btn-sm" onClick={onOpen}>Read narrative</button>
          <button className="btn btn-ghost btn-sm" onClick={onRegen} disabled={busy}>{busy ? "Rewriting…" : "Regenerate"}</button>
        </div>
      </div>
      <div style={{ padding: "12px 18px 14px", borderTop: "1px solid #F3F4F6", background: "#FCFCFB" }}>
        <Bc2Desir value={desir} onChange={onDesir}></Bc2Desir>
      </div>
    </div>
  );
}

function Bc2PostcardModal({ s, pc, Y, S, company, desir, onDesir, onSave, onClose }) {
  const [edit, setEdit] = React.useState(false);
  const [d, setD] = React.useState(pc);
  const q = BC.QUAD[s.id];
  const F = (k) => BC.fmt(d[k], Y, S);
  const field = (k, rows) => <textarea className="input textarea" rows={rows} value={d[k]} onChange={e => setD({ ...d, [k]: e.target.value })} style={{ minHeight: rows * 22 }}></textarea>;
  const axis = (a, pos) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <span style={{ fontSize: 12, color: "#6B7280" }}>{a.name}</span>
      <div style={{ display: "flex", gap: 4 }}>{[["lo", a.lo], ["hi", a.hi]].map(([k, l]) => <span key={k} style={{ ...bcUi.chip, background: pos === k ? s.color : "#F3F4F6", color: pos === k ? "#fff" : "#9CA3AF", fontWeight: pos === k ? 600 : 400 }}>{l}</span>)}</div>
    </div>
  );
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(30,27,46,.35)", zIndex: 50, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "40px 16px", overflowY: "auto" }}>
      <div onClick={e => e.stopPropagation()} className="card" style={{ padding: 0, width: "100%", maxWidth: 880, overflow: "hidden", display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(220px,1fr)" }}>
        <div style={{ padding: "24px 26px", display: "flex", flexDirection: "column", gap: 12, borderRight: "1px solid #F3F4F6" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
            <div><div style={{ ...bcUi.mono, color: s.color, fontWeight: 600 }}>Postcard from {Y}</div><div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{s.name}</div></div>
            <Bc2Stamp Y={Y} color={s.color}></Bc2Stamp>
          </div>
          {edit ? field("headline", 1) : <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15, textWrap: "balance" }}>{F("headline")}</div>}
          {edit ? field("story", 6) : <div style={{ fontSize: 15, lineHeight: 1.65, textWrap: "pretty" }}>{F("story")}</div>}
          {[["day", "A day in " + Y], ["us", "Where " + company + " stands"]].map(([k, l]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ ...bcUi.mono, color: "#9CA3AF" }}>{l}</span>
              {edit ? field(k, 3) : <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "#374151", textWrap: "pretty" }}>{F(k)}</div>}
            </div>
          ))}
          <div style={{ display: "flex", gap: 6, paddingTop: 4 }}>
            {edit ? <><button className="btn btn-primary btn-sm" onClick={() => { onSave(d); setEdit(false); }}>Save</button><button className="btn btn-ghost btn-sm" onClick={() => { setD(pc); setEdit(false); }}>Cancel</button></> : <button className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>Edit postcard</button>}
            <button className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={onClose}>Close</button>
          </div>
        </div>
        <div style={{ padding: "24px 22px", background: "#FCFCFB", display: "flex", flexDirection: "column", gap: 16 }}>
          <Bc2Desir value={desir} onChange={onDesir}></Bc2Desir>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Why this future?</span>
            <span style={bcUi.muted}>The AI found these two forces the most uncertain and most consequential for your question. This future sits here:</span>
            {axis(BC.AXES.x, q.x)}{axis(BC.AXES.y, q.y)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Signals pointing here</span>
            {BC.SIGNALS[s.id].map(x => <div key={x} style={{ fontSize: 12.5, lineHeight: 1.45, color: "#374151", paddingLeft: 10, borderLeft: "2px solid #E5E7EB" }}>{x}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

async function bc2AiPostcard(s, Y, company, focal) {
  const q = BC.QUAD[s.id];
  const prompt = `You write scenario-planning postcards from the future. Focal question: "${focal}". Company: ${company}. Scenario "${s.name}" (${s.tagline}): ${BC.AXES.x.name} = ${q.x === "hi" ? BC.AXES.x.hi : BC.AXES.x.lo}; ${BC.AXES.y.name} = ${q.y === "hi" ? BC.AXES.y.hi : BC.AXES.y.lo}. Write from inside the year ${Y}, present tense, plain concrete language, no hype. Use the literal token {Y} wherever the year appears. Return ONLY JSON: {"headline": "max 7 words", "story": "3-4 sentences starting with 'It is {Y}.'", "day": "one sentence: a concrete moment in someone's working day", "us": "one sentence: where ${company} stands"}`;
  return bc2Json(await window.claude.complete(prompt));
}

function Bc2Futures({ st, set, Y, S, scs, company, focal, chains }) {
  const [open, setOpen] = React.useState(null);
  const [busy, setBusy] = React.useState({});
  const [err, setErr] = React.useState("");
  if (!st.futuresReady) return <Bc2Generating Y={Y} onDone={() => set({ futuresReady: true })}></Bc2Generating>;
  const ranked = scs.filter(s => st.desir[s.id]).sort((a, b) => st.desir[b.id] - st.desir[a.id]);
  const rankOf = (id) => { const v = st.desir[id]; return v ? ranked.filter(s => st.desir[s.id] > v).length + 1 : null; };
  const setDesir = (id, v) => set({ desir: { ...st.desir, [id]: v } });
  const savePc = (id, d) => set({ postcards: { ...st.postcards, [id]: d } });
  const regen = async (s) => {
    setBusy(b => ({ ...b, [s.id]: true })); setErr("");
    try {
      const pc = { ...st.postcards[s.id], ...(await bc2AiPostcard(s, Y, company, focal)) };
      const base = (st.narratives && st.narratives[s.id]) || BC.NARRATIVES[s.id];
      const n = { ...base, ...(await bc2AiNarrative(s, Y, company, focal, pc)) };
      set({ postcards: { ...st.postcards, [s.id]: pc }, narratives: { ...(st.narratives || {}), [s.id]: n } });
    }
    catch (e) { setErr("Couldn't rewrite " + s.name + ". Try again."); }
    setBusy(b => ({ ...b, [s.id]: false }));
  };
  const unrated = scs.length - ranked.length;
  const byId = Object.fromEntries(scs.map(s => [s.id, s]));
  const axisLbl = { fontSize: 11.5, color: "#6B7280", fontWeight: 500 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ ...bcUi.muted, maxWidth: 680 }}>Four plausible futures, written from {Y} using what's in your knowledge base. Read each one and rate how much you'd want it. Your ratings decide what you'll try to make happen and what you'll try to prevent.</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {unrated > 0 ? <span style={{ fontSize: 12, color: "#B45309" }}>{unrated} to rate</span> : <span style={{ fontSize: 12, color: "#047857" }}>All rated</span>}
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(scs[0].id)}>Read all narratives</button>
          <button className="btn btn-ghost btn-sm" onClick={() => set({ futuresReady: false, postcards: JSON.parse(JSON.stringify(BC.POSTCARDS)), narratives: {} })}>Regenerate all</button>
        </div>
      </div>
      {err && <div style={{ fontSize: 12.5, color: "#B91C1C" }}>{err}</div>}
      <div className="bc2-quad-wrap">
        <div className="bc2-axis-y"><span style={axisLbl}>{BC.AXES.y.lo}</span><span style={{ ...bcUi.mono, color: "#9CA3AF" }}>{BC.AXES.y.name}</span><span style={axisLbl}>{BC.AXES.y.hi}</span></div>
        <div className="bc2-quad">
          {BC.GRID_ORDER.map(id => { const s = byId[id]; return <Bc2Postcard key={id} s={s} pc={st.postcards[id]} Y={Y} S={S} rank={rankOf(id)} desir={st.desir[id]} onDesir={v => setDesir(id, v)} onOpen={() => setOpen(id)} onRegen={() => regen(s)} busy={busy[id]}></Bc2Postcard>; })}
        </div>
        <span></span>
        <div className="bc2-axis-x"><span style={axisLbl}>← {BC.AXES.x.lo}</span><span style={{ ...bcUi.mono, color: "#9CA3AF" }}>{BC.AXES.x.name}</span><span style={axisLbl}>{BC.AXES.x.hi} →</span></div>
      </div>
      {open && <Bc2NarrativeReader scs={scs} startId={open} st={st} set={set} Y={Y} S={S} company={company} focal={focal} chains={chains || {}} onClose={() => setOpen(null)}></Bc2NarrativeReader>}
    </div>
  );
}

Object.assign(window, { Bc2Futures, Bc2Desir, Bc2Stamp, bc2Json });
