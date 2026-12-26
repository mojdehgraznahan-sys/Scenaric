// Matrix axis helpers — ported verbatim from the handoff page-matrix.jsx.
// assessIndependence() (the old hashed pseudo-random "sync %" heuristic) has been removed —
// replaced by the real AI-backed checkAxisIndependence (src/lib/actions/ai-matrix.ts).
import type { Signal } from "@/lib/types";

// Every real signal already carries its own two-sided framing (poleA/poleB, e.g. "Tariffs
// soften"/"Tariffs bite harder") — the axis's pos/neg are just that, never a generic "High"/
// "Low" stand-in. (Used to fall back to a hardcoded demo table keyed to old seed signal ids,
// which meant every real project's axis silently got fake pole labels.)
export function axisMeta(sig?: Signal): { axis: string; pos: string; neg: string } {
  if (!sig) return { axis: "—", pos: "High", neg: "Low" };
  return { axis: sig.title, pos: sig.poleB, neg: sig.poleA };
}
