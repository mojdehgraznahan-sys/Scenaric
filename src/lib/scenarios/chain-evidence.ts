// Checking the AI's walk back against the evidence it was given (Phase 4 of
// design/2027-01-01-signals-events-flow). A chain step may reuse an event the team kept on
// Signals; the model's word for which one is never trusted blindly:
//   - an "evidence" step must name an event that was offered, each at most once, and it keeps
//     that event's own wording — otherwise it becomes an ordinary new step;
//   - "imagined" steps (nobody on the team wrote them down) are capped, the rest become new steps.
// Pure, so it can be unit tested; ai-futures.ts's generateChain applies it.

export type ChainStepBasis = "evidence" | "new" | "imagined";

export interface DraftChainStep {
  title: string;
  basis: ChainStepBasis;
  from_event_id: string | null;
}

export function checkChainSteps<T extends DraftChainStep>(steps: T[], offered: Map<string, string>, maxImagined: number): T[] {
  const used = new Set<string>();
  let imagined = 0;
  return steps.map((e) => {
    if (e.basis === "evidence" || e.from_event_id) {
      const id = e.from_event_id;
      if (id && offered.has(id) && !used.has(id)) {
        used.add(id);
        return { ...e, basis: "evidence", from_event_id: id, title: offered.get(id)! };
      }
      return { ...e, basis: "new", from_event_id: null };
    }
    if (e.basis === "imagined" && imagined < maxImagined) {
      imagined++;
      return { ...e, from_event_id: null };
    }
    return { ...e, basis: "new", from_event_id: null };
  });
}
