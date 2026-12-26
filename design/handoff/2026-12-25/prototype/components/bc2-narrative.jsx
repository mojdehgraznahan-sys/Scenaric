// Backcast v2 — full scenario narratives, readable from the Futures page
BC.NARRATIVES = {
  sc1: {
    story: [
      "It is {Y}. The region that once looked like ten markets now behaves like one. The digital economy framework that ASEAN signed in the late 2020s did what few expected: it held. Data crosses borders under a single set of rules, and grid equipment certified in one member state is accepted in the others.",
      "The turning point was quiet. A handful of utilities ran a shared tender portal as a pilot, and it worked. Within two years, regional grid-interconnect tenders opened to any ASEAN bidder, and green-finance lenders adopted one taxonomy. Capital that had been hedging between blocs finally committed.",
      "The US–China truce never became friendship, but it lasted long enough for supply chains to stop bracing. Prices for storage fell as volume rose. Winning now depends on lifetime cost and delivery, not on who you know in each capital."
    ],
    life: [["Customers", "Utilities buy regionally and compare bids side by side. Procurement cycles are shorter and more price-driven."], ["Competitors", "Regional giants with scale win most tenders. Local players survive as installers and service partners."], ["Regulators", "Rules converge. National agencies compete on speed of approval, not on protection."]],
    us: { up: ["One platform can serve the whole region with light local edges", "Cross-border interconnect projects create large, repeatable orders"], down: ["Price competition compresses margins", "Scale rivals can outspend us on bids"] }
  },
  sc2: {
    story: [
      "It is {Y}. Every market in Southeast Asia is open for business, yet no two speak the same compliance language. Vietnam wrote data-residency rules stricter than its neighbours. Singapore and Indonesia published AI governance frameworks that never lined up. Mutual-recognition talks stalled and were quietly dropped.",
      "The result is a region of open doors and different locks. Products are certified country by country. A single cross-border install can require four separate checklists, and the large regional players, built for one platform, move slowly through each.",
      "Local challengers thrive. They ship faster, know the regulators, and win tenders their bigger rivals can't certify for in time. Speed has become more valuable than scale."
    ],
    life: [["Customers", "Utilities favour vendors already certified in their country. Switching costs rise."], ["Competitors", "Fast local integrators take share. Regional players split into country-specific product lines."], ["Regulators", "Each regime hardens on its own. Sandboxes multiply but don't interoperate."]],
    us: { up: ["Modular, per-country products become a moat", "Joining multiple sandboxes early pays off"], down: ["Single-platform investments underperform", "Compliance cost grows with every new market"] }
  },
  sc3: {
    story: [
      "It is {Y}. Relations between the major powers have thawed, and the fear of a sudden rupture has faded. But at home, every government wants the factories, the jobs, and the data inside its own borders. Détente abroad came with protectionism at home.",
      "Indonesia opened a review of its local-content rules in {S} and raised thresholds for grid equipment step by step until they reached sixty percent. Thailand offered tax holidays for in-country storage assembly. Tariffs rose on finished equipment while components stayed free, pushing assembly onshore.",
      "Today, joint ventures are effectively the only route to utility contracts. The cheapest bid often loses because it fails the local-content audit. Partnerships, not exports, decide who competes."
    ],
    life: [["Customers", "Utilities score bids on local content first, price second. Long-term relationships matter."], ["Competitors", "Subsidised national champions emerge. Foreign players compete through JVs."], ["Regulators", "Industrial policy drives procurement. Audits of local content are routine."]],
    us: { up: ["A strong Indonesian JV gives a protected position", "Subsidy schemes reward in-country assembly"], down: ["Thinner margins shared with partners", "Dependence on one partner's quality and politics"] }
  },
  sc4: {
    story: [
      "It is {Y}. The blocs hardened. What began as export-control consultations on power electronics became a full regime, and sanctions now reach every hyperscale cloud region in Southeast Asia. Governments were pushed to pick a technology bloc for grid control systems.",
      "A strait incident turned slow decoupling into a sudden one. Emergency export controls came within weeks. Indonesia tightened its foreign-ownership cap after its review. Capital stopped flowing into the region, and lead times for critical components tripled.",
      "Firms that built plants early were forced to sell them below book value. The market split into two incompatible halves. Survival now depends on flexibility: contracted capacity, deep inventory, and products certified for both sides."
    ],
    life: [["Customers", "Utilities delay projects and stockpile. Reliability of supply beats price."], ["Competitors", "Asset-heavy rivals exit. A few bloc-aligned players dominate each half."], ["Regulators", "Security screening governs everything. Procurement excludes one bloc or the other."]],
    us: { up: ["Asset-light model keeps us solvent while rivals exit", "Dual-bloc certification opens both halves"], down: ["Supply shocks stall delivery", "Growth in the region stalls for years"] }
  }
};

async function bc2AiNarrative(s, Y, company, focal, pc) {
  const q = BC.QUAD[s.id];
  const prompt = `You write scenario-planning narratives. Focal question: "${focal}". Company: ${company}. Scenario "${s.name}" (${s.tagline}): ${BC.AXES.x.name} = ${q.x === "hi" ? BC.AXES.x.hi : BC.AXES.x.lo}; ${BC.AXES.y.name} = ${q.y === "hi" ? BC.AXES.y.hi : BC.AXES.y.lo}. Its postcard headline: "${pc.headline}". Write from inside ${Y}, past tense for how we got here, present tense for now. Plain concrete language, no hype. Use the literal token {Y} for the year. Return ONLY JSON: {"story": ["3 paragraphs, 3-4 sentences each: the world now, how it happened, what decides winners"], "life": [["Customers","1 sentence"],["Competitors","1 sentence"],["Regulators","1 sentence"]], "us": {"up": ["2 short opportunities for ${company}"], "down": ["2 short threats"]}}`;
  return bc2Json(await window.claude.complete(prompt));
}

function Bc2NarrativeReader({ scs, startId, st, set, Y, S, company, focal, chains, onClose }) {
  const [id, setId] = React.useState(startId);
  const [edit, setEdit] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const scrollRef = React.useRef(null);
  const i = scs.findIndex(s => s.id === id), s = scs[i];
  const pc = st.postcards[id];
  const nar = (st.narratives && st.narratives[id]) || BC.NARRATIVES[id];
  const [draft, setDraft] = React.useState(nar.story.join("\n\n"));
  const F = (t) => BC.fmt(t, Y, S);
  const go = (nid) => { setId(nid); setEdit(false); setErr(""); if (scrollRef.current) scrollRef.current.scrollTop = 0; };
  const saveNar = (n) => set({ narratives: { ...(st.narratives || {}), [id]: n } });
  const regen = async () => {
    setBusy(true); setErr("");
    try { const d = await bc2AiNarrative(s, Y, company, focal, pc); saveNar({ ...nar, ...d }); }
    catch (e) { setErr("Couldn't rewrite this narrative. Try again."); }
    setBusy(false);
  };
  const desir = st.desir[id];
  const steps = (chains[id] || []).slice().sort((a, b) => a.t - b.t);
  const h = { fontSize: 13, fontWeight: 600, color: "#1E1B2E" };
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(30,27,46,.4)", zIndex: 100, display: "flex", justifyContent: "center", alignItems: "stretch", padding: "28px 16px" }}>
      <div onClick={e => e.stopPropagation()} className="card" style={{ padding: 0, width: "100%", maxWidth: 940, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 4, padding: "10px 12px", borderBottom: "1px solid #F3F4F6", alignItems: "center", flexWrap: "wrap" }}>
          {scs.map(x => (
            <button key={x.id} onClick={() => go(x.id)} style={{ display: "flex", gap: 7, alignItems: "center", padding: "6px 11px", border: "none", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: x.id === id ? 600 : 500, background: x.id === id ? "#F3F4F6" : "transparent", color: x.id === id ? "#1E1B2E" : "#6B7280" }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: x.color }}></span>{x.name}
            </button>
          ))}
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={onClose}>Close</button>
        </div>
        <div ref={scrollRef} style={{ overflowY: "auto", flex: 1 }}>
          <div style={{ height: 4, background: s.color }}></div>
          <div style={{ padding: "26px 34px 30px", display: "grid", gridTemplateColumns: "minmax(0,1fr) 250px", gap: 30 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ ...bcUi.mono, color: s.color, fontWeight: 600 }}>Future {i + 1} of {scs.length} · {s.tagline}</span>
                <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.12, textWrap: "balance" }}>{s.name}: {F(pc.headline)}</div>
              </div>
              {edit ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <textarea className="input textarea" rows={14} value={draft} onChange={e => setDraft(e.target.value)} style={{ minHeight: 300, lineHeight: 1.6 }}></textarea>
                  <span style={bcUi.muted}>Blank line between paragraphs. Use {"{Y}"} for the target year.</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-primary btn-sm" onClick={() => { saveNar({ ...nar, story: draft.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean) }); setEdit(false); }}>Save</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setEdit(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 14, opacity: busy ? 0.5 : 1 }}>
                  {nar.story.map((p, k) => <p key={k} style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: "#1F2937", textWrap: "pretty" }}>{F(p)}</p>)}
                </div>
              )}
              {!edit && <div style={{ display: "flex", gap: 6 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { setDraft(nar.story.join("\n\n")); setEdit(true); }}>Edit narrative</button>
                <button className="btn btn-ghost btn-sm" onClick={regen} disabled={busy}>{busy ? "Rewriting…" : "Regenerate"}</button>
                {err && <span style={{ fontSize: 12.5, color: "#B91C1C", alignSelf: "center" }}>{err}</span>}
              </div>}
              <div style={{ padding: "14px 16px", background: "#FAFAF9", borderRadius: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ ...bcUi.mono, color: "#9CA3AF" }}>A day in {Y}</span>
                <div style={{ fontSize: 14, lineHeight: 1.6, color: "#374151", fontStyle: "italic", textWrap: "pretty" }}>{F(pc.day)}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={h}>Who does what in {Y}</span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 10 }}>
                  {nar.life.map(([k, v]) => <div key={k} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "12px 13px", border: "1px solid #F3F4F6", borderRadius: 10 }}><span style={{ fontSize: 12, fontWeight: 600, color: s.color }}>{k}</span><span style={{ fontSize: 13, lineHeight: 1.5, color: "#374151", textWrap: "pretty" }}>{F(v)}</span></div>)}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={h}>What it means for {company}</span>
                <div style={{ fontSize: 14, lineHeight: 1.6, color: "#374151" }}>{F(pc.us)}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
                  {[["up", "Opportunities", "#047857"], ["down", "Threats", "#B91C1C"]].map(([k, l, c]) => (
                    <div key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <span style={{ ...bcUi.mono, color: c }}>{l}</span>
                      {nar.us[k].map(x => <div key={x} style={{ fontSize: 13, lineHeight: 1.45, color: "#374151", paddingLeft: 10, borderLeft: "2px solid " + c }}>{F(x)}</div>)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Bc2Desir value={desir} onChange={v => set({ desir: { ...st.desir, [id]: v } })}></Bc2Desir>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={h}>How we got here</span>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {steps.map((e, k) => (
                    <div key={e.id} style={{ display: "grid", gridTemplateColumns: "40px 12px minmax(0,1fr)", gap: 8 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: "#6B7280", paddingTop: 1 }}>{BC.yearOf(e.t, S, Y)}</span>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}><span style={{ width: 8, height: 8, borderRadius: 99, background: s.color, marginTop: 4 }}></span>{k < steps.length - 1 && <span style={{ flex: 1, width: 2, background: "#F3F4F6" }}></span>}</div>
                      <span style={{ fontSize: 12.5, lineHeight: 1.45, color: "#374151", paddingBottom: 12 }}>{e.title}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={h}>Early signs, today</span>
                {BC.SIGNALS[id].map(x => <div key={x} style={{ fontSize: 12.5, lineHeight: 1.45, color: "#374151", paddingLeft: 10, borderLeft: "2px solid #E5E7EB" }}>{x}</div>)}
              </div>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", borderTop: "1px solid #F3F4F6" }}>
          {i > 0 ? <button className="btn btn-ghost btn-sm" onClick={() => go(scs[i - 1].id)}>← {scs[i - 1].name}</button> : <span></span>}
          {i < scs.length - 1 ? <button className="btn btn-primary btn-sm" onClick={() => go(scs[i + 1].id)}>Next: {scs[i + 1].name} →</button> : <button className="btn btn-primary btn-sm" onClick={onClose}>Done reading</button>}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { Bc2NarrativeReader });
