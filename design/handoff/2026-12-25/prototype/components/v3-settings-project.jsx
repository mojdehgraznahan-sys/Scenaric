// Settings › Project for scenaric v3: everything from onboarding, editable in one place.
// Order: project name → time horizon → company → industry (required) → your answers → your story (narrative) → industry research.
// Every change saves on its own; there is no Save button for the basics.
function V3ProjectSettings() {
  const store = window.FM.useStore();
  const O = window.V3Onb;
  const [v3, setV3] = window.useV3();
  const iv = v3.iv || {};
  const [open, setOpen] = React.useState(O.CHAPTERS[0].id);
  const [editing, setEditing] = React.useState(null);
  const [draft, setDraft] = React.useState({});
  const [writeNow, setWriteNow] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState(null);
  const ctx = { h: O.hLabel(v3.horizon), end: O.years(v3.horizon).end };

  // A project made before v3 has no v3 record yet: start from what the project already knows. Industry stays empty, so it must be chosen.
  React.useEffect(() => {
    if (v3.projectName || !store.project) return;
    const old = (store.onboarding && store.onboarding.interview) || {};
    const uncert = [old.uncert, old.o2, old.o3, old.open].filter(x => x && x.trim()).join("; ");
    setV3({
      projectName: store.project.name || "",
      horizon: O.HORIZONS.some(h => h[0] === store.project.horizon) ? store.project.horizon : v3.horizon,
      industry: "", // never carried over: the user chooses it
      iv: { awake: old.awake || "", decision: old.decision || "", owner: old.owner || "", uncert, o1: old.o1 || "", know: old.know || "", given: old.given || "", actors: old.actors || "", good: old.good || "", bad: old.bad || "", ...iv },
    });
  }, []);

  // An industry that was filled in for the user (not chosen by them) is cleared, so they pick one themselves.
  React.useEffect(() => { if (v3.industry && !v3.industryChosen) setV3({ industry: "" }); }, []);

  // Keep the project record (sidebar, top bar, other pages) in step with what's edited here.
  const n = v3.narrative;
  React.useEffect(() => {
    const p = store.project || {};
    const next = { ...p, name: v3.projectName || p.name, horizon: v3.horizon, industry: v3.industry, company: v3.company, focal_question: (n && n.focal) || p.focal_question };
    if (["name", "horizon", "industry", "company", "focal_question"].some(k => next[k] !== p[k])) store.setProject(next);
  }, [v3.projectName, v3.horizon, v3.industry, v3.company, n && n.focal]);

  const change = (p) => { setV3(p); setSavedAt(Date.now()); };
  const lbl = { fontSize: 12, color: "#6B7280", fontWeight: 500, marginBottom: 6, display: "block" };
  const mono = { fontFamily: "var(--font-mono)", fontSize: 10.5, letterSpacing: ".06em" };
  const total = O.CHAPTERS.reduce((k, c) => k + c.qs.length, 0);
  const answered = O.CHAPTERS.reduce((k, c) => k + c.qs.filter(q => (iv[q.id] || "").trim()).length, 0);
  const startEdit = (c) => { setDraft(Object.fromEntries(c.qs.map(q => [q.id, iv[q.id] || ""]))); setEditing(c.id); setOpen(c.id); };
  const saveAnswers = () => { setV3(cur => ({ iv: { ...(cur.iv || {}), ...draft } })); setEditing(null); setSavedAt(Date.now()); };
  const noIndustry = !v3.industry;
  const time = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, color: "#6B7280" }}>Your project setup and onboarding answers. Changes save automatically.</span>
        {savedAt && <span role="status" style={{ fontSize: 12, color: "#047857" }}>✓ Saved · {time}</span>}
      </div>

      <label style={{ display: "block" }}><span style={lbl}>Project name</span>
        <input className="input" value={v3.projectName} onChange={e => change({ projectName: e.target.value })} placeholder="e.g. APAC Expansion 2030"></input>
      </label>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={lbl}>Time horizon</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>
          {O.HORIZONS.map(([k, l, sub]) => (
            <button key={k} type="button" aria-pressed={v3.horizon === k} onClick={() => change({ horizon: k })} style={{ textAlign: "left", padding: "10px 12px", borderRadius: 10, border: "1px solid " + (v3.horizon === k ? "#F97316" : "#E5E7EB"), background: v3.horizon === k ? "#FFF7ED" : "#fff", cursor: "pointer", fontFamily: "inherit" }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#1E1B2E" }}>{l}</span>
              <span style={{ display: "block", fontSize: 11.5, color: "#6B7280", marginTop: 2 }}>{sub}</span>
            </button>
          ))}
        </div>
        <span style={{ fontSize: 12, color: "#6B7280" }}>Your scenarios run to {O.years(v3.horizon).span}. Changing this updates the questions below; your existing scenarios aren't rebuilt until you ask.</span>
      </fieldset>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label style={{ display: "block" }}><span style={lbl}>Company <span style={{ fontWeight: 400 }}>· optional</span></span>
          <input className="input" value={v3.company} onChange={e => change({ company: e.target.value })} placeholder="e.g. Helios Grid"></input>
        </label>
        <label style={{ display: "block" }}><span style={lbl}>Industry <span style={{ color: "#B91C1C" }} aria-hidden="true">*</span></span>
          <select className="input" required aria-required="true" aria-invalid={noIndustry} value={v3.industry} onChange={e => change({ industry: e.target.value, industryChosen: true })} style={{ color: noIndustry ? "#6B7280" : "#1E1B2E", borderColor: noIndustry ? "#DC2626" : undefined }}>
            <option value="" disabled>Choose your industry</option>
            {O.INDUSTRIES.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
          {noIndustry && <span role="alert" style={{ fontSize: 12, color: "#B91C1C" }}>Choose an industry. It's required, and research and scenarios depend on it.</span>}
        </label>
      </div>

      <section aria-label="Your answers" style={{ borderTop: "1px solid #F3F4F6", paddingTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Your answers</div>
            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>What you told us during onboarding. Your story and scenarios are drawn from these.</div>
          </div>
          <span style={{ ...mono, color: "#6B7280" }}>{answered} OF {total} ANSWERED</span>
        </div>
        {O.CHAPTERS.map((c, i) => {
          const isOpen = open === c.id, isEdit = editing === c.id;
          const count = c.qs.filter(q => (iv[q.id] || "").trim()).length;
          const missing = c.qs.some(q => !q.opt && !(iv[q.id] || "").trim());
          return (
            <div key={c.id} style={{ border: "1px solid #E5E7EB", borderRadius: 10, background: "#fff", overflow: "hidden" }}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", border: "none", background: isOpen ? "#FAFAFA" : "#fff", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                <span style={{ width: 22, height: 22, borderRadius: 6, background: "#FFF7ED", color: "#C2410C", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11.5, fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "#1E1B2E", flex: 1 }}>{O.fill(c.title, ctx)}</span>
                <span style={{ fontSize: 11.5, color: missing ? "#B45309" : "#6B7280" }}>{count ? count + "/" + c.qs.length : "Not answered"}</span>
                <span aria-hidden="true" style={{ color: "#6B7280", fontSize: 11, transform: isOpen ? "rotate(90deg)" : "none", transition: "transform .15s" }}>▶</span>
              </button>
              {isOpen && (
                <div style={{ padding: "4px 14px 14px", display: "flex", flexDirection: "column", gap: 12 }}>
                  {c.qs.map(q => {
                    const a = (iv[q.id] || "").trim();
                    return (
                      <label key={q.id} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 500 }}>{O.fill(q.q, ctx)}{q.opt ? <span style={{ fontWeight: 400 }}> · optional</span> : null}</span>
                        {isEdit
                          ? <textarea className="input textarea" rows={q.big ? 3 : 2} value={draft[q.id] || ""} placeholder={q.ph || ""} onChange={e => { const val = e.target.value; setDraft(d => ({ ...d, [q.id]: val })); }} style={{ minHeight: q.big ? 72 : 48 }}></textarea>
                          : <span style={{ fontSize: 13.5, lineHeight: 1.55, color: a ? "#1E1B2E" : "#6B7280", fontStyle: a ? "normal" : "italic", whiteSpace: "pre-wrap" }}>{a || "No answer"}</span>}
                      </label>
                    );
                  })}
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {isEdit
                      ? <><button className="btn btn-primary btn-sm" onClick={saveAnswers}>Save answers</button><button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button></>
                      : <button className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>Edit answers</button>}
                    {isEdit && <span style={{ fontSize: 11.5, color: "#6B7280" }}>Saving answers doesn't rewrite your story. Use "Regenerate narrative" below to update it.</span>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section aria-label="Your story" style={{ borderTop: "1px solid #F3F4F6", paddingTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Your story</div>
          <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>The AI's narrative of the uncertainties you face, ending with your focal question. Edit it here; it saves as you type.</div>
        </div>
        {n || writeNow
          ? <O.V3Narrative v3={v3} setV3={setV3}></O.V3Narrative>
          : <div style={{ border: "1px dashed #E5E7EB", borderRadius: 12, padding: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: "#4B5563" }}>No story yet. The AI can write one from your answers{noIndustry ? " once you've chosen an industry" : ""}.</span>
              <button className="btn btn-primary btn-sm" disabled={noIndustry || !(iv.decision || "").trim()} onClick={() => setWriteNow(true)}><Icons.Sparkle size={12} stroke="#fff"/> Write my story with AI</button>
            </div>}
      </section>

      <section aria-label="Industry research" style={{ borderTop: "1px solid #F3F4F6", paddingTop: 18 }}>
        <O.V3Research v3={v3} setV3={setV3} inline></O.V3Research>
      </section>
    </div>
  );
}
window.V3ProjectSettings = V3ProjectSettings;

// The Settings page as in v2, with the Project tab replaced. Team, AI Analyst, Integrations and Billing are unchanged.
function V3PageSettings({ navigate }) {
  const store = window.FM.useStore();
  const [tab, setTab] = React.useState("Project");

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 20 }} className="scroll-y">
      <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 16 }}>
        <div className="card" style={{ padding: 8, alignSelf: "start" }}>
          {["Project", "Team", "AI Analyst", "Integrations", "Billing"].map(t => (
            <button key={t}
              onClick={() => setTab(t)}
              style={{
                width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: 7,
                border: "none", background: tab === t ? "#FFF7ED" : "transparent",
                color: tab === t ? "#C2410C" : "#374151",
                fontSize: 13, fontWeight: 500, cursor: "pointer", marginBottom: 2,
              }}
            >{t}</button>
          ))}
        </div>

        <div className="card" style={{ padding: 24 }}>
          <h2 style={{ margin: "0 0 14px", fontSize: 18, fontWeight: 600 }}>{tab}</h2>

          {tab === "Project" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <V3ProjectSettings/>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "16px 0", borderTop: "1px solid #F3F4F6" }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: "#EF4444" }}>Reset prototype</div>
                  <div style={{ fontSize: 12, color: "#6B7280" }}>Clear all saved prototype data and return to the landing page.</div>
                </div>
                <button className="btn btn-ghost btn-sm" style={{ color: "#EF4444", borderColor: "#FECACA" }} onClick={() => { try { localStorage.removeItem("fm.v3"); } catch (e) {} store.reset(); }}>Reset</button>
              </div>
            </div>
          )}

          {tab === "Team" && (
            <div>
              {[
                { name: "John Doe", role: "Owner", initials: "JD", bg: "#E5E7EB", fg: "#6B7280" },
                { name: "Sarah Chen", role: "Contributor", initials: "SC", bg: "#DBEAFE", fg: "#1D4ED8" },
                { name: "Maya R.", role: "Consultant", initials: "MR", bg: "#EDE9FE", fg: "#6D28D9" },
              ].map(m => (
                <div key={m.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid #F3F4F6" }}>
                  <span style={{ width: 32, height: 32, borderRadius: 999, background: m.bg, color: m.fg, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600 }}>{m.initials}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>{m.name}</div>
                    <div style={{ fontSize: 11.5, color: "#9CA3AF", fontFamily: "var(--font-mono)" }}>{m.role.toUpperCase()}</div>
                  </div>
                  <button className="btn btn-ghost btn-sm">Manage</button>
                </div>
              ))}
              <button className="btn btn-soft btn-sm" style={{ marginTop: 14 }}><Icons.Plus size={12}/> Invite member</button>
            </div>
          )}

          {tab === "AI Analyst" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.55 }}>
                Configure how the AI Analyst reads your knowledge base and proposes signals.
              </div>
              {[
                { label: "Auto-extract insights from new sources", on: true },
                { label: "Suggest signals from external news feeds", on: true },
                { label: "Send weekly scenario digest", on: false },
                { label: "Use Schwartz framework strictly (vs. exploratory)", on: true },
              ].map((s, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #F3F4F6" }}>
                  <div style={{ fontSize: 13.5 }}>{s.label}</div>
                  <Toggle on={s.on}/>
                </div>
              ))}
            </div>
          )}

          {tab === "Integrations" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                { name: "Slack", desc: "Push signposts and alerts to channels", connected: true },
                { name: "Notion", desc: "Sync narratives to your team wiki", connected: false },
                { name: "Bloomberg", desc: "Auto-import macro data into Signals", connected: false },
                { name: "RSS Feeds", desc: "Watch sources for relevant signals", connected: true },
              ].map(intg => (
                <div key={intg.name} style={{ border: "1px solid #E5E7EB", borderRadius: 10, padding: 14, background: "#fff" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{intg.name}</div>
                    <span className={"badge " + (intg.connected ? "badge-low" : "badge-mid")} style={{ fontSize: 10 }}>{intg.connected ? "Connected" : "Available"}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#6B7280", marginBottom: 12, lineHeight: 1.5 }}>{intg.desc}</div>
                  <button className={"btn " + (intg.connected ? "btn-ghost" : "btn-soft") + " btn-sm"}>
                    {intg.connected ? "Manage" : "Connect"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === "Billing" && (
            <div>
              <div style={{ background: "#FFF7ED", border: "1px solid #FED7AA", borderRadius: 10, padding: 16, marginBottom: 18 }}>
                <div style={{ fontSize: 11, color: "#C2410C", fontFamily: "var(--font-mono)", letterSpacing: ".06em", marginBottom: 4 }}>CURRENT PLAN</div>
                <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.015em" }}>Pro · $49/seat/mo</div>
                <div style={{ fontSize: 13, color: "#9A3412", marginTop: 4 }}>3 of 5 seats used · Renews March 14, 2026</div>
              </div>
              <button className="btn btn-primary btn-sm">Manage subscription</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
window.PageSettings = V3PageSettings;
