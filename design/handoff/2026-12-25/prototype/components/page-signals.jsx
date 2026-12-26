// Signals Library — host for the store-agnostic SignalsLibraryV2 (components/signals-v2.jsx).
// Previous flip/toggle version kept in page-signals-v1.jsx (not loaded).
function PageSignals({ navigate }) {
  const store = window.FM.useStore();
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const patchEvent = (id, fn) => store.setEvents(prev => (prev || []).map(e => e.id === id ? fn(e) : e));
  const api = {
    addEvent: async (e) => { const ev = { id: uid("ev"), links: [], ...e }; store.setEvents(prev => [...(prev || []), ev]); return ev; },
    updateEvent: async (id, patch) => patchEvent(id, e => ({ ...e, ...patch })),
    addForce: async (f) => { const s = { id: uid("sg"), source: "Manual", ...f }; store.setSignals(prev => [s, ...prev]); return s; },
    linkEvent: async (eventId, sig, side) => patchEvent(eventId, e => ({ ...e, links: [...(e.links || []).filter(l => l.sigId !== sig.id), { sigId: sig.id, side, toward: window.slPole(sig, side) }] })),
    unlinkEvent: async (eventId, sigId) => patchEvent(eventId, e => ({ ...e, links: (e.links || []).filter(l => l.sigId !== sigId) })),
    suggestForce: (d) => window.SLMock.suggestForce(d, store.signals),
    groupInbox: (ids) => window.SLMock.groupInbox(ids, store.events || [], store.signals),
    generateForPole: (sig, side) => window.SLMock.generateForPole(sig, side, store.events || []),
  };
  const q = new URLSearchParams((window.location.hash.split("?")[1]) || "");
  const insights = (store.seed && store.seed.extracted_insights) || [];
  const mergeInsight = insights.find(i => i.id === q.get("mergeInsight")) || null;
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 20 }} className="scroll-y">
      <div className="card" style={{ padding: 18 }}>
        <window.SignalsLibraryV2 signals={store.signals} events={store.events || []} api={api} onNavigate={navigate} insights={insights} mergeInsight={mergeInsight} onMergeDone={() => navigate("/app/signals")}></window.SignalsLibraryV2>
      </div>
    </div>
  );
}

window.PageSignals = PageSignals;
