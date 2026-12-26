import { describe, expect, it } from "vitest";
import { applyEdit, canLink, countInYear, insertNewEvent, removeEvent, swapWithNeighbour, toggleLink, yearIsFull } from "./chain-ops";

const ev = (id: string, year: number, links: string[] = [], sort = 0) => ({ id, year, sort, links });
const chain = [ev("a", 2027, ["c"]), ev("b", 2028), ev("c", 2029), ev("d", 2029)];
const ids = (l: { id: string }[]) => l.map((e) => e.id);

describe("chain-ops", () => {
  it("counts and limits events per year", () => {
    expect(countInYear(chain, 2029)).toBe(2);
    expect(countInYear(chain, 2029, "c")).toBe(1);
    expect(yearIsFull(chain, 2029)).toBe(true);
    expect(yearIsFull(chain, 2028)).toBe(false);
  });

  it("removing an event drops links that point at it", () => {
    const out = removeEvent(chain, "c");
    expect(ids(out)).toEqual(["a", "b", "d"]);
    expect(out[0].links).toEqual([]);
  });

  it("toggles a link on and off", () => {
    const on = toggleLink(chain, "a", "d");
    expect(on[0].links).toEqual(["c", "d"]);
    expect(toggleLink(on, "a", "c")[0].links).toEqual(["d"]);
  });

  it("only links forward", () => {
    expect(canLink(chain, "a", "c")).toBe(true);
    expect(canLink(chain, "c", "a")).toBe(false);
    expect(canLink(chain, "a", "a")).toBe(false);
  });

  it("swapping with a neighbour exchanges places and years", () => {
    const out = swapWithNeighbour(chain, "b", 1);
    expect(ids(out)).toEqual(["a", "c", "b", "d"]);
    expect(out[1].year).toBe(2028);
    expect(out[2].year).toBe(2029);
    expect(swapWithNeighbour(chain, "a", -1)).toEqual(chain);
  });

  it("adds a new event at the end of its year", () => {
    expect(ids(insertNewEvent(chain, ev("n", 2028), null, true))).toEqual(["a", "b", "n", "c", "d"]);
    expect(ids(insertNewEvent(chain, ev("n", 2026), null, true))).toEqual(["n", "a", "b", "c", "d"]);
  });

  it("adds a new event right after a given one in the same year", () => {
    expect(ids(insertNewEvent(chain, ev("n", 2029), "c", false))).toEqual(["a", "b", "c", "n", "d"]);
  });

  it("an edit that changes the year moves the event", () => {
    expect(ids(applyEdit(chain, ev("a", 2028)))).toEqual(["b", "a", "c", "d"]);
    expect(applyEdit(chain, { ...chain[1], links: ["d"] })[1].links).toEqual(["d"]);
  });
});
