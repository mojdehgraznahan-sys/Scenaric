// Scenaric.ai — main router & state context (v3 copy: fixes the fm.matrix initial value, which crashed a fresh browser)
const { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } = React;

const StoreContext = createContext(null);
const useStore = () => useContext(StoreContext);

function useRoute() {
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const path = hash.replace(/^#/, "") || "/";
  const navigate = useCallback((p) => { window.location.hash = p.startsWith("#") ? p : "#" + p; }, []);
  return [path, navigate];
}

function usePersistentState(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) return JSON.parse(stored);
    } catch {}
    return initial;
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
    // Broadcast so other hook instances bound to the same key stay in sync.
    try { window.dispatchEvent(new CustomEvent("fm:persist", { detail: { key, val } })); } catch {}
  }, [key, val]);
  useEffect(() => {
    const onSync = (e) => {
      if (!e.detail || e.detail.key !== key) return;
      setVal(prev => {
        const next = e.detail.val;
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
    };
    window.addEventListener("fm:persist", onSync);
    return () => window.removeEventListener("fm:persist", onSync);
  }, [key]);
  return [val, setVal];
}

function StoreProvider({ children }) {
  const seed = window.FM_DATA;

  // Auth (simulated)
  const [authed, setAuthed] = usePersistentState("fm.authed", false);
  const [accountType, setAccountType] = usePersistentState("fm.accountType", "self");
  const [user, setUser] = usePersistentState("fm.user", { name: "John Doe", email: "john@acme.co", initials: "JD" });

  // Onboarding
  const [onboarding, setOnboarding] = usePersistentState("fm.onb", {
    step: 1,
    focal: seed.project.focal_question,
    refined: null,
    horizon: "5-10 years",
    name: seed.project.name,
    summary: seed.project.summary,
    industry: "Technology",
    complete: false,
  });

  // Project state
  const [project, setProject] = usePersistentState("fm.project", seed.project);
  const [projects, setProjects] = usePersistentState("fm.projects", seed.projects);
  const [activeProjectId, setActiveProjectId] = usePersistentState("fm.activeProjectId", (seed.projects[0] && seed.projects[0].id) || null);
  const [sources, setSources] = usePersistentState("fm.sources", seed.sources);
  const [signals, setSignals] = usePersistentState("fm.signals", seed.signals);
  const [events, setEvents] = usePersistentState("fm.events", seed.events);
  // Backfill fields added to the seed after an older copy was persisted; never overwrites user values.
  React.useEffect(() => {
    let changed = false;
    const byId = Object.fromEntries((seed.events || []).map(e => [e.id, e]));
    const next = (events || []).map(e => {
      const s = byId[e.id];
      if (!s) return e;
      const fill = {};
      ["category", "body", "precursor"].forEach(k => { if (e[k] === undefined && s[k] !== undefined) fill[k] = s[k]; });
      if (Object.keys(fill).length) { changed = true; return { ...e, ...fill }; }
      return e;
    });
    const have = new Set(next.map(e => e.id));
    (seed.events || []).filter(e => /^ev[ik]/.test(e.id) && !have.has(e.id)).forEach(e => { next.push(e); changed = true; });
    if (changed) setEvents(next);
    const sById = Object.fromEntries((seed.signals || []).map(s => [s.id, s]));
    let sChanged = false;
    const sNext = (signals || []).map(s => {
      const src = sById[s.id];
      if (!src || (s.poles && s.origin)) return s;
      sChanged = true;
      // v2 seed: neutral force titles + Knowledge Base provenance.
      return { ...s, poles: s.poles || src.poles, poleAliases: s.poleAliases || src.poleAliases, title: src.title, body: src.body, origin: src.origin, fromInsights: src.fromInsights };
    });
    if (sChanged) setSignals(sNext);
  }, []);
  const [matrixDotsRaw, setMatrixDots] = usePersistentState("fm.matrix", seed.matrix_dots);
  // An older build saved a string here; anything that is not a list falls back to the seed.
  const matrixDots = Array.isArray(matrixDotsRaw) ? matrixDotsRaw : seed.matrix_dots;
  const [axisHeadlines, setAxisHeadlines] = usePersistentState("fm.axisHeadlines", {});
  // Backfill event-based placement answers for seed dots onto older persisted copies.
  useEffect(() => {
    const byId = Object.fromEntries((seed.matrix_dots || []).map(x => [x.id, x]));
    let changed = false;
    const next = (matrixDots || []).map(x => {
      const s = byId[x.id];
      if (!s || x.confirmed !== undefined || !s.confirmed) return x;
      changed = true;
      return { ...x, x: s.x, y: s.y, impactAns: s.impactAns, plausible: s.plausible, confirmed: true };
    });
    if (changed) setMatrixDots(next);
  }, []);
  const [selectedDot, setSelectedDot] = useState("d2");
  const [scenarios, setScenarios] = usePersistentState("fm.scenarios", seed.scenarios);
  const [indicators, setIndicators] = usePersistentState("fm.indicators", seed.indicators);
  const [strategies, setStrategies] = usePersistentState("fm.strategies", seed.strategies);
  const [criticalUncertainties, setCriticalUncertainties] = usePersistentState("fm.cu", ["sg2", "sg4"]); // AI Adoption, US-China decoupling
  const [navCollapsed, setNavCollapsed] = usePersistentState("fm.navCollapsed", false);

  const store = {
    seed,
    authed, setAuthed,
    accountType, setAccountType,
    user, setUser,
    onboarding, setOnboarding,
    project, setProject,
    projects, setProjects,
    activeProjectId, setActiveProjectId,
    sources, setSources,
    signals, setSignals,
    events, setEvents,
    matrixDots, setMatrixDots,
    axisHeadlines, setAxisHeadlines,
    selectedDot, setSelectedDot,
    scenarios, setScenarios,
    indicators, setIndicators,
    strategies, setStrategies,
    criticalUncertainties, setCriticalUncertainties,
    navCollapsed, setNavCollapsed,
    reset: () => {
      ["fm.authed","fm.accountType","fm.user","fm.onb","fm.project","fm.sources","fm.signals","fm.events","fm.matrix","fm.axisHeadlines","fm.scenarios","fm.indicators","fm.strategies","fm.cu"].forEach(k => localStorage.removeItem(k));
      window.location.hash = "#/";
      window.location.reload();
    },
  };
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

function App() {
  const [path, navigate] = useRoute();

  // Decide which screen — read components from window (they live in other Babel scripts)
  let screen;
  const inApp = path.startsWith("/app");
  if (path === "/" || path === "") {
    screen = <window.Landing navigate={navigate} />;
  } else if (path === "/login" || path === "/signup") {
    screen = <window.Auth navigate={navigate} mode={path.replace("/","")} />;
  } else if (path.startsWith("/onboarding")) {
    screen = <window.Onboarding navigate={navigate} />;
  } else if (inApp) {
    screen = <window.AppShell navigate={navigate} path={path} />;
  } else {
    screen = <window.Landing navigate={navigate} />;
  }

  return screen;
}

// Expose for sub-modules — must happen before mount
window.FM = {
  useStore, usePersistentState, StoreContext, StoreProvider, App,
  useRoute,
  // Re-export react hooks for sub-files that need them via window.FM
  React, useState, useEffect, useRef, useMemo, useCallback,
};


// Shows what went wrong instead of a blank page, with a way to clear saved prototype data.
class FmErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    const reset = () => { try { Object.keys(localStorage).filter(k => k.startsWith("fm.")).forEach(k => localStorage.removeItem(k)); } catch (e) {} window.location.hash = "#/"; window.location.reload(); };
    return (
      <div style={{ maxWidth: 560, margin: "80px auto", padding: 24, fontFamily: "sans-serif", border: "1px solid #E5E7EB", borderRadius: 12, background: "#fff" }}>
        <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>The prototype couldn't start</h1>
        <p style={{ fontSize: 14, color: "#4B5563", lineHeight: 1.5 }}>Data saved in this browser by an earlier version may be out of date. Resetting clears the prototype's saved data and starts it fresh.</p>
        <pre style={{ fontSize: 12, background: "#F9FAFB", padding: 10, borderRadius: 8, whiteSpace: "pre-wrap" }}>{String(this.state.err && this.state.err.message || this.state.err)}</pre>
        <button onClick={reset} style={{ padding: "10px 16px", borderRadius: 8, border: "none", background: "#F97316", color: "#fff", fontSize: 14, cursor: "pointer" }}>Reset prototype data</button>
      </div>
    );
  }
}

// Defer mount until next tick so any later-attached components register first.
// (Babel-standalone runs type="text/babel" in document order; app.jsx must be LAST.)
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <FmErrorBoundary>
    <StoreProvider>
      <App />
    </StoreProvider>
  </FmErrorBoundary>
);
