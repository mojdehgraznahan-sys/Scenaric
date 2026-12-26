// Backcast v2 — Step 2: event chains per scenario, ranked likelihood × impact
const BC2_L = ["Very unlikely", "Unlikely", "Even odds", "Likely", "Very likely"];
const BC2_I = ["Minor", "Some", "Moderate", "Major", "Decisive"];
function bc2Score(e) { return e.L && e.I ? e.L * e.I : 0; }
function bc2Tier(v) { return v >= 15 ? ["High", "#B91C1C", "#FEF2F2"] : v >= 8 ? ["Medium", "#92400E", "#FFFBEB"] : v ? ["Low", "#374151", "#F3F4F6"] : ["Unranked", "#9CA3AF", "#fff"]; }

function Bc2Rate({ label, value, onChange, names }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span style={{ fontSize: 11.5, color: "#6B7280", width: 66 }}>{label}</span>
      <div style={{ display: "flex", gap: 3 }}>
        {[1, 2, 3, 4, 5].map(v => <button key={v} title={names[v - 1]} onClick={() => onChange(v)} style={{ width: 26, height: 24, border: "1px solid " + (value === v ? "#1E1B2E" : "#E5E7EB"), borderRadius: 6, background: value === v ? "#1E1B2E" : value && v < value ? "#E5E7EB" : "#fff", color: value === v ? "#fff" : "#6B7280", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer" }}>{v}</button>)}
      </div>
      <span style={{ fontSize: 11.5, color: value ? "#374151" : "#C4C4C4" }}>{value ? names[value - 1] : "—"}</span>
    </div>
  );
}

function Bc2Plot({ evs, color }) {
  const cells = {};
  evs.forEach((e, i) => { if (e.L && e.I) { const k = e.L + "-" + e.I; (cells[k] = cells[k] || []).push(i + 1); } });
  return (
    <div style={{ display: "grid", gridTemplateColumns: "16px minmax(0,1fr)", gap: 6 }}>
      <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 10.5, color: "#9CA3AF", textAlign: "center" }}>Impact →</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 2, aspectRatio: "1" }}>
          {[5, 4, 3, 2, 1].map(I => [1, 2, 3, 4, 5].map(L => {
            const v = L * I, n = cells[L + "-" + I] || [];
            return <div key={L + "-" + I} style={{ borderRadius: 4, background: v >= 15 ? "#FEF2F2" : v >= 8 ? "#FFFBEB" : "#F7F7F5", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 2, padding: 2 }}>
              {n.map(k => <span key={k} style={{ width: 18, height: 18, borderRadius: 99, background: color, color: "#fff", fontSize: 10, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{k}</span>)}
            </div>;
          }))}
        </div>
        <div style={{ fontSize: 10.5, color: "#9CA3AF", textAlign: "center" }}>Likelihood →</div>
      </div>
    </div>
  );
}

async function bc2AiChain(s, pc, n, S, Y, focal) {
  const prompt = `You are a scenario planner using backcasting. Focal question: "${focal}". End state in ${Y} — scenario "${s.name}": ${BC.fmt(pc.story, Y, S)} Walk back from ${Y} to ${S}. Produce exactly ${n} events that chain causally: each event makes the next one possible, and the last one produces the end state. Years must be between ${S + 1} and ${Y}, earliest first, with no more than 3 events in any one year. Return ONLY a JSON array of objects: {"year": number, "title": "short, concrete, observable event", "why": "one sentence: why it had to happen before the next", "forces": ["1-2 driving forces"], "indicator": "what to watch", "threshold": "counts as happened when…", "influence": "high|some|none (can a mid-size company move it?)"}`;
  const arr = bc2Json(await window.claude.complete(prompt), true);
  const yrs = Math.max(1, Y - S);
  let evs = arr.slice(0, n).map((e, i) => ({ id: "ai" + Date.now() + i, sc: s.id, t: (Math.max(S + 1, Math.min(Y, +e.year || S + 1)) - S) / yrs, title: String(e.title || ""), why: String(e.why || ""), forces: Array.isArray(e.forces) ? e.forces.slice(0, 2) : [], indicator: e.indicator || "", threshold: e.threshold || "", influence: ["high", "some", "none"].includes(e.influence) ? e.influence : "some", move: "" }));
  if (Object.values(BC.yearCounts(evs, S, Y)).some(c => c > 3)) evs = BC.spread(evs, S, Y);
  return evs.sort((a, b) => a.t - b.t);
}

function Bc2Chains({ st, Y, S, scs, chains, setChain, sc, setSc, focal }) {
  const [editing, setEditing] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const s = scs.find(x => x.id === sc), pc = st.postcards[sc];
  const evs = chains[sc].slice().sort((a, b) => a.t - b.t);
  const yrs = Math.max(1, Y - S), n = BC.chainSize(yrs);
  const counts = BC.yearCounts(evs, S, Y);
  const allYears = []; for (let y = S + 1; y <= Y; y++) allYears.push(y);
  const openYears = (own) => allYears.filter(y => (counts[y] || 0) < 3 || y === own);
  const rankedN = evs.filter(bc2Score).length;
  const patch = (id, p) => setChain(sc, evs.map(e => e.id === id ? { ...e, ...p } : e));
  const save = (f) => { const ex = evs.some(e => e.id === f.id); setChain(sc, ex ? evs.map(e => e.id === f.id ? f : e) : [...evs, f]); setEditing(null); };
  const del = (id) => setChain(sc, evs.filter(e => e.id !== id));
  const gen = async () => {
    setBusy(true); setErr("");
    try { setChain(sc, await bc2AiChain(s, pc, n, S, Y, focal)); } catch (e) { setErr("The AI couldn't build this chain. Try again."); }
    setBusy(false);
  };
  const dLbl = BC.DESIR.find(d => d[0] === st.desir[sc]);
  const top = evs.map((e, i) => ({ e, i })).filter(x => bc2Score(x.e)).sort((a, b) => bc2Score(b.e) - bc2Score(a.e)).slice(0, 3);
  const node = (e, i) => {
    const [tl, tf, tb] = bc2Tier(bc2Score(e));
    if (editing === e.id) return <div key={e.id} style={{ paddingLeft: 82, paddingBottom: 16 }}><BcEventForm init={e} years={openYears(BC.yearOf(e.t, S, Y))} S={S} Y={Y} onSave={save} onCancel={() => setEditing(null)}></BcEventForm></div>;
    return (
      <div key={e.id} className="bc-node" style={{ display: "flex", gap: 14 }}>
        <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 13, fontWeight: 600, color: "#374151", paddingTop: 2 }}>{BC.yearOf(e.t, S, Y)}</div>
        <div style={{ width: 22, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 22, height: 22, borderRadius: 99, border: "2px solid " + s.color, background: "#fff", color: s.color, fontSize: 10.5, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span></div>
        <div style={{ padding: "0 0 22px", minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", justifyContent: "space-between" }}>
            <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, textWrap: "pretty", paddingTop: 2 }}>{e.title}</div>
            <div style={{ display: "flex", gap: 2, flexShrink: 0, alignItems: "center" }}>
              <div className="bc-node-act" style={{ display: "flex", gap: 2 }}>
                <button className="btn btn-ghost btn-sm" style={{ border: "none", padding: "3px 7px" }} onClick={() => setEditing(e.id)}>Edit</button>
                <button className="btn btn-ghost btn-sm" style={{ border: "none", padding: "3px 7px", color: "#9CA3AF" }} onClick={() => del(e.id)}>Remove</button>
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: tb, color: tf, border: "1px solid " + (bc2Score(e) ? "transparent" : "#E5E7EB"), whiteSpace: "nowrap" }}>{tl}{bc2Score(e) ? " · " + bc2Score(e) : ""}</span>
            </div>
          </div>
          {e.why && <div style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.5 }}><span style={{ color: "#9CA3AF" }}>Leads on because: </span>{e.why}</div>}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>{e.forces.map(f => <span key={f} style={bcUi.chip}>{f}</span>)}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 10px", background: "#FAFAFA", borderRadius: 8, marginTop: 2 }}>
            <Bc2Rate label="Likelihood" value={e.L} names={BC2_L} onChange={v => patch(e.id, { L: v })}></Bc2Rate>
            <Bc2Rate label="Impact" value={e.I} names={BC2_I} onChange={v => patch(e.id, { I: v })}></Bc2Rate>
          </div>
        </div>
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={bcUi.muted}>One future at a time. Start at the postcard and walk back to today: each event made the next one possible. Rate every event on how likely it is and how much it would matter.</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {scs.map((x, k) => { const c = chains[x.id], r = c.filter(bc2Score).length, on = x.id === sc; return (
          <button key={x.id} onClick={() => { setSc(x.id); setEditing(null); }} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 10, border: "1px solid " + (on ? x.color : "#E5E7EB"), background: on ? "#fff" : "#FAFAFA", fontFamily: "inherit", cursor: "pointer", textAlign: "left" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: x.color }}></span>
            <span style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: 13, fontWeight: 600, color: "#1E1B2E" }}>{k + 1}. {x.name}</span><span style={{ fontSize: 11, color: r === c.length && r ? "#047857" : "#9CA3AF" }}>{r === c.length && r ? "✓ All ranked" : r + " of " + c.length + " ranked"}</span></span>
          </button>); })}
      </div>
      <div className="bc2-chain-grid">
        <div className="card" style={{ padding: "22px 20px 6px", position: "relative", minWidth: 0 }}>
          <div style={{ position: "absolute", left: 20 + 54 + 14 + 10, top: 34, bottom: 38, width: 2, background: "linear-gradient(" + s.color + "," + s.color + "33)" }}></div>
          <div style={{ position: "relative", opacity: busy ? 0.4 : 1 }}>
            <div style={{ display: "flex", gap: 14 }}>
              <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 15, fontWeight: 700, color: s.color }}>{Y}</div>
              <div style={{ width: 22, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 16, height: 16, borderRadius: 99, background: s.color, marginTop: 2 }}></span></div>
              <div style={{ padding: "0 0 24px", minWidth: 0 }}>
                <div style={{ ...bcUi.mono, color: s.color }}>End state · {s.name}</div>
                <div style={{ fontSize: 16, fontWeight: 600, marginTop: 3 }}>{BC.fmt(pc.headline, Y, S)}</div>
                <div style={{ ...bcUi.muted, marginTop: 2 }}>{dLbl ? "You rated this future: " + dLbl[1].toLowerCase() + "." : "Not rated yet."}</div>
              </div>
            </div>
            {evs.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => node(e, i))}
            <div style={{ display: "flex", gap: 14 }}>
              <div style={{ width: 54, flexShrink: 0, textAlign: "right", fontSize: 15, fontWeight: 700 }}>Now</div>
              <div style={{ width: 22, display: "flex", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 14, height: 14, borderRadius: 4, background: "#1E1B2E", marginTop: 3 }}></span></div>
              <div style={{ padding: "0 0 22px" }}><div style={{ fontSize: 15, fontWeight: 600 }}>{S}: where you are today</div></div>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, position: "sticky", top: 16 }}>
          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}><span style={{ fontSize: 13, fontWeight: 600 }}>Chain length</span><span style={{ fontSize: 13, fontWeight: 700 }}>{evs.length} / {n}</span></div>
            <span style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.5 }}>{n} events for a {yrs}-year horizon, never more than 3 in one year.</span>
            {evs.length < n && <span style={{ fontSize: 12, color: "#B45309" }}>{n - evs.length} missing.</span>}
            {err && <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button className="btn btn-ghost btn-sm" onClick={gen} disabled={busy}>{busy ? "Building chain…" : evs.length < n ? "Fill with AI" : "Rebuild with AI"}</button>
              {editing !== "new" && evs.length < 3 * yrs && <button className="btn btn-ghost btn-sm" onClick={() => setEditing("new")}>+ Add event</button>}
            </div>
            {editing === "new" && <BcEventForm init={{ id: "e" + Date.now(), sc, t: (openYears()[0] - S) / yrs, title: "", why: "", forces: [], indicator: "", threshold: "", influence: "some", move: "" }} years={openYears()} S={S} Y={Y} onSave={save} onCancel={() => setEditing(null)}></BcEventForm>}
          </div>
          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ fontSize: 13, fontWeight: 600 }}>Likelihood × impact</span><span style={{ fontSize: 12, color: "#6B7280" }}>{rankedN} of {evs.length}</span></div>
            <Bc2Plot evs={evs} color={s.color}></Bc2Plot>
            {top.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 4, borderTop: "1px solid #F3F4F6" }}>
              <span style={{ ...bcUi.mono, color: "#9CA3AF" }}>Top priorities</span>
              {top.map(({ e, i }) => <div key={e.id} style={{ display: "flex", gap: 8, fontSize: 12.5, lineHeight: 1.4 }}><span style={{ fontWeight: 700, color: s.color }}>{i + 1}</span><span style={{ flex: 1 }}>{e.title}</span><span style={{ fontWeight: 600, color: bc2Tier(bc2Score(e))[1] }}>{bc2Score(e)}</span></div>)}
            </div>}
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { Bc2Chains, bc2Score });
