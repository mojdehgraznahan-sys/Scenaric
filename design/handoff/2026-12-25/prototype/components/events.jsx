// Events: single occurrences (observed or possible) linked to forces.
const EVENT_PAST_RE = /\b(announced|raised|signed|launched|passed|approved|banned|cut|reversed|broke|hit|confirmed|added|mandated|elected|imposed|lifted|acquired|ruled|froze|collapsed|defaulted|adds|raises|signs|launches|passes|approves|bans|cuts|reverses|breaks|hits|confirms|mandates|imposes|lifts|acquires|rules|freezes|collapses|defaults)\b/i;
const EVENT_DATE_RE = /\b(19|20)\d{2}\b|\bQ[1-4]\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d/i;
function looksLikeEvent(t) {
  if (!t) return null;
  if (EVENT_PAST_RE.test(t)) return { status: "observed", why: "uses a past-tense action" };
  if (EVENT_DATE_RE.test(t)) return { status: "possible", why: "names a specific date" };
  return null;
}

const evMono = { fontSize: 10.5, fontFamily: "var(--font-mono)", letterSpacing: ".06em" };

function LikelihoodPill({ value }) {
  if (!value) return null;
  const n = value === "High" ? 3 : value === "Medium" ? 2 : 1;
  return (
    <span title="Likelihood of this event — never applied to scenarios" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "2px 8px", borderRadius: 999, border: "1px solid #E5E7EB", background: "#fff", ...evMono, fontSize: 9.5, color: "#6B7280" }}>
      <span style={{ display: "flex", gap: 2 }}>{[1, 2, 3].map(i => <span key={i} style={{ width: 4, height: 8, borderRadius: 1, background: i <= n ? "#F97316" : "#E5E7EB" }}></span>)}</span>
      {value.toUpperCase()}
    </span>
  );
}

function EventTag({ children, tone }) {
  const t = { ind: ["#EFF6FF", "#1D4ED8"], wild: ["#F5F3FF", "#7C3AED"], obs: ["#F3F4F6", "#374151"] }[tone];
  return <span style={{ padding: "2px 7px", borderRadius: 999, background: t[0], color: t[1], ...evMono, fontSize: 9.5 }}>{children}</span>;
}

function EventRow({ ev, sigId, signals, showSignals }) {
  const possible = ev.status === "possible";
  const link = sigId && ev.links.find(l => l.sigId === sigId);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "64px 14px minmax(0,1fr)", gap: 8, alignItems: "start" }}>
      <div style={{ ...evMono, color: possible ? "#C2410C" : "#6B7280", paddingTop: 2, textAlign: "right" }}>{ev.date}</div>
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
        <span style={{ width: 9, height: 9, borderRadius: 999, background: possible ? "#fff" : "#374151", border: possible ? `1.5px dashed ${ev.wildcard ? "#8B5CF6" : "#F97316"}` : "none" }}></span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
        <div style={{ fontSize: 13, lineHeight: 1.4, color: "#1E1B2E", fontWeight: 500, textWrap: "pretty" }}>{ev.title}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {link && <span style={{ fontSize: 11.5, color: "#6B7280" }}>pushes toward <b style={{ color: "#1E1B2E", fontWeight: 600 }}>{link.toward}</b></span>}
          {showSignals && ev.links.map(l => {
            const s = signals.find(x => x.id === l.sigId);
            return s ? <span key={l.sigId} className={"chip chip-" + s.category.toLowerCase()} style={{ fontSize: 10.5 }}>{s.title} → {l.toward}</span> : null;
          })}
          {possible && <LikelihoodPill value={ev.likelihood}/>}
          {ev.indicatorId && <EventTag tone="ind">INDICATOR</EventTag>}
          {ev.wildcard && <EventTag tone="wild">WILDCARD</EventTag>}
          {!possible && ev.source && <span style={{ ...evMono, color: "#9CA3AF" }}>{ev.source.toUpperCase()}</span>}
        </div>
        {ev.precursor && <div style={{ fontSize: 11.5, color: "#6B7280" }}>Early sign: {ev.precursor}</div>}
      </div>
    </div>
  );
}

function TodayDivider() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr)", gap: 8, alignItems: "center", margin: "2px 0" }}>
      <div style={{ ...evMono, color: "#F97316", fontWeight: 600, textAlign: "right" }}>TODAY</div>
      <div style={{ height: 1, background: "repeating-linear-gradient(90deg,#F97316 0 4px,transparent 4px 8px)" }}></div>
    </div>
  );
}

// Per-signal timeline: observed evidence above TODAY, possible events ahead below it.
function SignalEventTimeline({ sigId, events, signals }) {
  const mine = events.filter(e => e.links.some(l => l.sigId === sigId));
  const obs = mine.filter(e => e.status === "observed");
  const pos = mine.filter(e => e.status === "possible");
  if (!mine.length) return <div style={{ fontSize: 12.5, color: "#9CA3AF", padding: "6px 0" }}>No events linked yet. Attach past news as evidence, or add possible future events to watch.</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {obs.length > 0 && <div style={{ ...evMono, color: "#9CA3AF" }}>EVIDENCE · OBSERVED</div>}
      {obs.map(e => <EventRow key={e.id} ev={e} sigId={sigId} signals={signals}/>)}
      <TodayDivider/>
      {pos.length > 0 && <div style={{ ...evMono, color: "#9CA3AF" }}>AHEAD · POSSIBLE</div>}
      {pos.map(e => <EventRow key={e.id} ev={e} sigId={sigId} signals={signals}/>)}
      {!pos.length && <div style={{ fontSize: 12, color: "#9CA3AF" }}>No possible events yet.</div>}
    </div>
  );
}

function EventCount({ sigId, events }) {
  const mine = events.filter(e => e.links.some(l => l.sigId === sigId));
  const o = mine.filter(e => e.status === "observed").length, p = mine.length - o;
  if (!mine.length) return null;
  return (
    <div style={{ display: "flex", gap: 10, fontSize: 11, color: "#6B7280" }}>
      {o > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: "#374151" }}></span>{o} evidence</span>}
      {p > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: 999, border: "1.5px dashed #F97316" }}></span>{p} ahead</span>}
    </div>
  );
}

// Flip card: both faces share one grid cell so height = taller face.
function FlipCard({ flipped, front, back, focused, id }) {
  return (
    <div data-card-id={id} style={{ perspective: 1200, borderRadius: 10, boxShadow: focused ? "0 0 0 2px #F97316, 0 0 0 6px rgba(249,115,22,.18)" : "none", transition: "box-shadow .2s" }}>
      <div style={{ display: "grid", transformStyle: "preserve-3d", transition: "transform .45s cubic-bezier(.2,.7,.2,1)", transform: flipped ? "rotateY(180deg)" : "none", height: "100%" }}>
        <div style={{ gridArea: "1/1", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", display: "flex", pointerEvents: flipped ? "none" : "auto" }} aria-hidden={flipped}>{front}</div>
        <div style={{ gridArea: "1/1", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg)", display: "flex", pointerEvents: flipped ? "auto" : "none" }} aria-hidden={!flipped}>{back}</div>
      </div>
    </div>
  );
}

const cardFace = (extra) => ({ flex: 1, border: "1px solid #E5E7EB", borderRadius: 10, padding: 14, background: "#fff", display: "flex", flexDirection: "column", gap: 8, minWidth: 0, ...extra });

function FlipHint({ label }) {
  return <span style={{ ...evMono, fontSize: 9.5, color: "#9CA3AF", display: "inline-flex", alignItems: "center", gap: 4 }}>{label} ↻</span>;
}

function eventCategory(ev, signals) {
  if (ev.category) return ev.category;
  const s = ev.links[0] && signals.find(x => x.id === ev.links[0].sigId);
  return s ? s.category : "Political";
}

// Event card: front = the event; back = forces it's linked to.
function EventCard({ ev, signals, flipped, onFlip, focused, onJump }) {
  const possible = ev.status === "possible";
  const cat = eventCategory(ev, signals);
  const statusText = ev.wildcard ? "WILDCARD" : possible ? "POSSIBLE" : "OBSERVED";
  const lk = ev.likelihood || "";
  const front = (
    <div onClick={onFlip} style={cardFace({ cursor: "pointer" })}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className={"chip chip-" + cat.toLowerCase()}>{cat}</span>
        <span style={{ fontSize: 10.5, fontFamily: "var(--font-mono)", color: ev.wildcard ? "#7C3AED" : "#9CA3AF", whiteSpace: "nowrap" }}>{statusText} · {ev.date}</span>
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, color: "#1E1B2E", letterSpacing: "-0.01em" }}>{ev.title}</div>
      <div style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.5, flex: 1 }}>{ev.body}</div>
      {ev.precursor && <div style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.45 }}><span style={{ fontSize: 11, color: "#9CA3AF", fontFamily: "var(--font-mono)" }}>EARLY SIGN </span>{ev.precursor}</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, color: "#9CA3AF", fontFamily: "var(--font-mono)", width: 78 }}>IMPACT</span>
          <Stars value={ev.impact || 0} size={11}/>
          {!possible && ev.source && <span style={{ marginLeft: "auto", fontSize: 10.5, color: "#9CA3AF", fontFamily: "var(--font-mono)" }}>{ev.source.toUpperCase()}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }} title={possible ? "Likelihood of this event happening" : "This event has already happened"}>
          <span style={{ fontSize: 11, color: "#9CA3AF", fontFamily: "var(--font-mono)", width: 78 }}>LIKELIHOOD</span>
          {possible ? (
            <>
              <span style={{ display: "flex", gap: 2 }}>{[1, 2, 3].map(i => <span key={i} style={{ width: 10, height: 6, borderRadius: 2, background: i <= (lk === "High" ? 3 : lk === "Medium" ? 2 : lk === "Low" ? 1 : 0) ? "#F97316" : "#E5E7EB" }}></span>)}</span>
              <span className={"badge " + (lk === "High" ? "badge-high" : lk === "Medium" ? "badge-mid" : "badge-low")} style={{ marginLeft: "auto" }}>{lk || "Not set"}</span>
            </>
          ) : (
            <span className="badge" style={{ marginLeft: "auto", background: "#F3F4F6", color: "#374151" }}>Occurred</span>
          )}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #F3F4F6", paddingTop: 8, marginTop: 2, gap: 8 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#6B7280" }}>
          {ev.links.length} linked {ev.links.length === 1 ? "force" : "forces"}
          {ev.indicatorId && <EventTag tone="ind">INDICATOR</EventTag>}
        </span>
        <FlipHint label="FORCES"/>
      </div>
    </div>
  );
  const back = (
    <div onClick={onFlip} style={cardFace({ cursor: "pointer", background: "#FAFAF9" })}>
      <div style={{ ...evMono, color: "#9CA3AF" }}>LINKED FORCES</div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#1E1B2E", lineHeight: 1.35 }}>{ev.title}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
        {ev.links.map(l => {
          const s = signals.find(x => x.id === l.sigId);
          if (!s) return null;
          return (
            <button key={l.sigId} onClick={(e) => { e.stopPropagation(); onJump(s.id); }} style={{ textAlign: "left", border: "1px solid #E5E7EB", background: "#fff", borderRadius: 8, padding: "8px 10px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className={"chip chip-" + s.category.toLowerCase()} style={{ fontSize: 10 }}>{s.category}</span>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#1E1B2E", lineHeight: 1.3 }}>{s.title}</span>
              </span>
              <span style={{ fontSize: 11.5, color: "#6B7280" }}>pushes toward <b style={{ color: "#1E1B2E", fontWeight: 600 }}>{l.toward}</b> →</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><FlipHint label="EVENT"/></div>
    </div>
  );
  return <FlipCard id={ev.id} flipped={flipped} front={front} back={back} focused={focused}/>;
}

// Back face of a signal card: its events, observed then possible.
function SignalCardBack({ sig, events, onFlip, onJump, onDetails }) {
  const mine = events.filter(e => e.links.some(l => l.sigId === sig.id));
  const sorted = [...mine.filter(e => e.status === "observed"), ...mine.filter(e => e.status === "possible")];
  return (
    <div onClick={onFlip} style={cardFace({ cursor: "pointer", background: "#FAFAF9" })}>
      <div style={{ ...evMono, color: "#9CA3AF" }}>LINKED EVENTS</div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#1E1B2E", lineHeight: 1.35 }}>{sig.title}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
        {sorted.map(e => {
          const possible = e.status === "possible";
          const l = e.links.find(x => x.sigId === sig.id);
          return (
            <button key={e.id} onClick={(x) => { x.stopPropagation(); onJump(e.id); }} style={{ textAlign: "left", border: `1px ${possible ? "dashed" : "solid"} ${e.wildcard ? "#C4B5FD" : possible ? "#FDBA74" : "#E5E7EB"}`, background: "#fff", borderRadius: 8, padding: "7px 10px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12.5, fontWeight: 500, color: "#1E1B2E", lineHeight: 1.35 }}>{e.title}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                {possible ? <LikelihoodPill value={e.likelihood}/> : <span style={{ ...evMono, fontSize: 9.5, color: "#374151" }}>{e.date.toUpperCase()}</span>}
                {l && <span style={{ fontSize: 11, color: "#6B7280" }}>→ {l.toward}</span>}
              </span>
            </button>
          );
        })}
        {!sorted.length && <div style={{ fontSize: 12, color: "#9CA3AF" }}>No events linked yet.</div>}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button className="btn btn-ghost btn-sm" onClick={(x) => { x.stopPropagation(); onDetails(); }}>Timeline & details</button>
        <FlipHint label="FORCE"/>
      </div>
    </div>
  );
}

// Wildcards live off the matrix: they break the frame rather than move along an axis.
function WildcardLane({ events }) {
  const wc = events.filter(e => e.wildcard);
  return (
    <div style={{ border: "1px solid #DDD6FE", background: "#F5F3FF", borderRadius: 12, padding: 12, marginTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "#6D28D9" }}>Wildcards</span>
        <span style={{ ...evMono, fontSize: 9.5, color: "#7C3AED" }}>NOT PLOTTED</span>
      </div>
      <div style={{ fontSize: 11, color: "#6D28D9", marginBottom: 8, lineHeight: 1.45 }}>Low-likelihood, high-impact events that would break the scenario frame. Watched, not ranked.</div>
      {wc.map(e => (
        <div key={e.id} style={{ padding: "7px 0", borderTop: "1px solid #EDE9FE", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ fontSize: 12, color: "#1E1B2E", fontWeight: 500, lineHeight: 1.35 }}>{e.title}</div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <LikelihoodPill value={e.likelihood}/>
            <span style={{ ...evMono, fontSize: 9.5, color: "#6B7280" }}>IMPACT {e.impact}/5</span>
          </div>
          {e.precursor && <div style={{ fontSize: 11, color: "#6B7280" }}>Early sign: {e.precursor}</div>}
        </div>
      ))}
      {!wc.length && <div style={{ fontSize: 11.5, color: "#7C3AED" }}>No wildcards yet.</div>}
    </div>
  );
}

// Add Signal with event detection: soft-warns and offers to attach as an event instead.
function AddSignalModal({ onClose, signals, onAddSignal, onAddEvent }) {
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [category, setCategory] = React.useState("Political");
  const [target, setTarget] = React.useState(signals[0] ? signals[0].id : "");
  const [toward, setToward] = React.useState("");
  const [likelihood, setLikelihood] = React.useState("Medium");
  const hit = looksLikeEvent(title);
  const [override, setOverride] = React.useState(false);
  const asEvent = hit && !override;
  const ok = title.trim().length >= 6 && (!asEvent || (target && toward.trim()));
  const submit = () => {
    if (!ok) return;
    if (asEvent) onAddEvent({ id: "ev" + Date.now(), category: signals.find(s => s.id === target)?.category, body: "", status: hit.status, date: hit.status === "observed" ? "Recent" : "Future", title: title.trim(), impact: 3, likelihood: hit.status === "possible" ? likelihood : undefined, links: [{ sigId: target, toward: toward.trim() }] });
    else onAddSignal({ id: "sg" + Date.now(), category, source: "Manual", title: title.trim(), body: body.trim(), impact: 3, uncertainty: "Medium" });
    onClose();
  };
  const lab = { fontSize: 12, color: "#374151", display: "block", marginBottom: 5, fontWeight: 500 };
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={e => e.stopPropagation()} className="card slide-up" style={{ maxWidth: 520, width: "100%", padding: 22, borderRadius: 16, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Add signal</h3>
          <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6B7280" }}><Icons.X size={16}/></button>
        </div>
        <label><span style={lab}>Force</span>
          <input className="input" autoFocus value={title} onChange={e => { setTitle(e.target.value); setOverride(false); }} placeholder="e.g. Direction of SEA foreign-ownership regulation"/>
          <span style={{ fontSize: 11, color: "#9CA3AF", display: "block", marginTop: 5 }}>A driver that could plausibly go more than one way over your horizon.</span>
        </label>
        {hit && (
          <div style={{ border: "1px solid #FDE68A", background: "#FFFBEB", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12.5, color: "#92400E", lineHeight: 1.5 }}>This reads like an <b>{hit.status === "observed" ? "observed" : "possible"} event</b> — it {hit.why}. Events attach to a force as {hit.status === "observed" ? "evidence" : "something to watch"}, so the matrix stays made of forces.</div>
            {asEvent ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
                  <label><span style={{ ...lab, fontSize: 11.5 }}>Attach to force</span>
                    <select className="input" value={target} onChange={e => setTarget(e.target.value)}>{signals.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
                  </label>
                  <label><span style={{ ...lab, fontSize: 11.5 }}>Pushes it toward</span>
                    <input className="input" value={toward} onChange={e => setToward(e.target.value)} placeholder="e.g. Openness"/>
                  </label>
                </div>
                {hit.status === "possible" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: "#92400E" }}>Likelihood</span>
                    {["Low", "Medium", "High"].map(l => <button key={l} type="button" onClick={() => setLikelihood(l)} className="btn btn-sm" style={{ background: likelihood === l ? "#F97316" : "#fff", color: likelihood === l ? "#fff" : "#6B7280", border: "1px solid " + (likelihood === l ? "#F97316" : "#E5E7EB") }}>{l}</button>)}
                  </div>
                )}
                <button type="button" onClick={() => setOverride(true)} style={{ alignSelf: "flex-start", border: "none", background: "none", padding: 0, fontSize: 11.5, color: "#92400E", textDecoration: "underline", cursor: "pointer" }}>It's a force — add as a signal anyway</button>
              </>
            ) : <div style={{ fontSize: 11.5, color: "#92400E" }}>Adding as a signal.</div>}
          </div>
        )}
        {!asEvent && (
          <>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["Social", "Technology", "Economic", "Ecological", "Political"].map(c => <button key={c} type="button" onClick={() => setCategory(c)} className={"chip chip-" + c.toLowerCase()} style={{ cursor: "pointer", outline: category === c ? "2px solid currentColor" : "none", outlineOffset: 1 }}>{c}</button>)}
            </div>
            <label><span style={lab}>Description</span><textarea rows={2} className="input textarea" value={body} onChange={e => setBody(e.target.value)} placeholder="How it could play out, and why it matters to your focal question"></textarea></label>
          </>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!ok} style={{ opacity: ok ? 1 : 0.45 }} onClick={submit}>{asEvent ? "Add as event" : "Add signal"}</button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { looksLikeEvent, LikelihoodPill, EventRow, SignalEventTimeline, EventCount, WildcardLane, AddSignalModal, FlipCard, FlipHint, EventCard, SignalCardBack, eventCategory });
