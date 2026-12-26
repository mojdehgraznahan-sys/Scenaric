// Matrix page — host for the store-agnostic MatrixV2 (components/matrix-v2.jsx).
// Previous drag/star-rating version kept in page-matrix-v1.jsx (not loaded).
function PageMatrix({ navigate }) {
  const store = window.FM.useStore();
  const [reaxisOpen, setReaxisOpen] = React.useState(false);
  const [buildOpen, setBuildOpen] = React.useState(false);
  const hasScenarios = (store.scenarios || []).some(s => !s.archived);
  const dots = store.matrixDots || [];
  const placements = dots.map(d => ({ sigId: d.sigId, x: d.x, y: d.y, label: d.label, impactAns: d.impactAns, plausible: d.plausible, confirmed: !!d.confirmed }));
  const api = {
    setPlacement: async (sigId, p) => store.setMatrixDots(prev => {
      const list = prev || [];
      const sig = store.signals.find(s => s.id === sigId) || {};
      const hit = list.find(d => d.sigId === sigId);
      const row = { ...(hit || { id: "d_" + sigId, sigId, category: sig.category }), x: p.x, y: p.y, impactAns: p.impactAns, plausible: p.plausible, confirmed: true };
      return hit ? list.map(d => d.sigId === sigId ? row : d) : [...list, row];
    }),
    setAxes: async (ids) => store.setCriticalUncertainties(ids),
    setPoles: async (sigId, poles) => store.setSignals(prev => prev.map(s => s.id !== sigId ? s : { ...s, poles, poleAliases: { ...(s.poleAliases || {}), ...(s.poles && s.poles[0] ? { [s.poles[0]]: "a" } : {}), ...(s.poles && s.poles[1] ? { [s.poles[1]]: "b" } : {}) } })),
    setHeadline: async (sigId, side, eventId) => store.setAxisHeadlines(h => ({ ...(h || {}), [sigId + ":" + side]: eventId })),
  };
  const project = store.project || {};
  const onb = store.onboarding || {};
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 20 }} className="scroll-y">
      <div className="card" style={{ padding: 18 }}>
        <window.MatrixV2
          signals={store.signals}
          events={store.events || []}
          placements={placements}
          axes={store.criticalUncertainties || []}
          headlines={store.axisHeadlines || {}}
          focal={onb.refined || onb.focal || project.focal_question || store.seed.project.focal_question}
          horizon={onb.horizon || project.horizon || store.seed.project.horizon}
          api={api}
          lockAxes={hasScenarios}
          onReaxis={() => setReaxisOpen(true)}
          onBuildScenarios={() => { if (hasScenarios) navigate("/app/canvas"); else setBuildOpen(true); }}
          buildLabel={hasScenarios ? "Open scenarios on Canvas →" : "Build scenarios from these worlds →"}
          onNavigate={navigate}
        ></window.MatrixV2>
      </div>
      <window.ReAxisModal open={reaxisOpen} onClose={() => setReaxisOpen(false)} navigate={navigate}></window.ReAxisModal>
      <window.BuildScenariosModal open={buildOpen} onClose={() => setBuildOpen(false)} navigate={navigate}></window.BuildScenariosModal>
    </div>
  );
}

window.PageMatrix = PageMatrix;
