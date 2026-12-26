// Pure edits to a scenario's event chain — shared by Storyline's full editor (story-chain.tsx)
// and the Futures card back (chain-card-back.tsx), so both change the chain the same way.
//
// A chain has two kinds of arrow:
//  * the sequence: each event leads to the next one in order (solid arrows) — changed by
//    moving an event earlier or later;
//  * links: an event's `links` are extra "also leads to" arrows to later events (dashed).
// Every function returns a new list in sequence order; the caller saves it with
// saveChainEvents, which persists both.
import { MAX_PER_YEAR } from "./backcast";

export interface ChainEventLike {
  id: string;
  year: number;
  sort: number;
  links: string[];
}

export function sortSequence<T extends ChainEventLike>(evs: readonly T[]): T[] {
  return [...evs].sort((a, b) => a.year - b.year || a.sort - b.sort);
}

/** How many events sit in `year`, optionally not counting one of them. */
export function countInYear(evs: readonly ChainEventLike[], year: number, except?: string): number {
  return evs.filter((e) => e.year === year && e.id !== except).length;
}

export function yearIsFull(evs: readonly ChainEventLike[], year: number, except?: string): boolean {
  return countInYear(evs, year, except) >= MAX_PER_YEAR;
}

/** Removes an event and every link pointing at it. */
export function removeEvent<T extends ChainEventLike>(evs: readonly T[], id: string): T[] {
  return evs.filter((e) => e.id !== id).map((e) => ({ ...e, links: e.links.filter((l) => l !== id) }));
}

/** Adds the "also leads to" link from → to, or removes it if it's already there. */
export function toggleLink<T extends ChainEventLike>(evs: readonly T[], fromId: string, toId: string): T[] {
  return evs.map((x) => (x.id === fromId ? { ...x, links: x.links.includes(toId) ? x.links.filter((v) => v !== toId) : [...x.links, toId] } : x));
}

/** True when `toId` comes after `fromId` in the sequence — links only ever point forward. */
export function canLink(evs: readonly ChainEventLike[], fromId: string, toId: string): boolean {
  const order = evs.map((e) => e.id);
  const a = order.indexOf(fromId);
  const b = order.indexOf(toId);
  return a >= 0 && b > a;
}

/** Swaps an event with its neighbour (dir -1 = earlier, 1 = later); each keeps the other's slot. */
export function swapWithNeighbour<T extends ChainEventLike>(evs: readonly T[], id: string, dir: 1 | -1): T[] {
  const list = evs.slice();
  const i = list.findIndex((e) => e.id === id);
  const n = list[i + dir];
  if (i < 0 || !n) return list;
  const a = list[i];
  list[i] = { ...n, year: a.year, sort: a.sort };
  list[i + dir] = { ...a, year: n.year, sort: n.sort };
  return list;
}

/**
 * Inserts a new event. With `afterId` set and in the same year, it goes right after that event;
 * otherwise after the last event before its year (or, when `atEnd`, after the last event in its
 * year too).
 */
export function insertNewEvent<T extends ChainEventLike>(evs: readonly T[], ev: T, afterId: string | null, atEnd: boolean): T[] {
  const af = afterId ? evs.find((e) => e.id === afterId) : undefined;
  let a: string | null = null;
  evs.forEach((e) => {
    if (af && e.year === ev.year) {
      if (e.id === af.id) a = af.id;
    } else if (atEnd ? e.year <= ev.year : e.year < ev.year) {
      a = e.id;
    }
  });
  const list = evs.slice();
  const at = a ? list.findIndex((e) => e.id === a) + 1 : 0;
  list.splice(at, 0, ev);
  return list;
}

/** Saves an edited event; a changed year moves it to the end of its new year. */
export function applyEdit<T extends ChainEventLike>(evs: readonly T[], edited: T): T[] {
  const old = evs.find((e) => e.id === edited.id);
  if (!old || old.year === edited.year) return evs.map((e) => (e.id === edited.id ? edited : e));
  const rest = evs.filter((e) => e.id !== edited.id);
  let at = 0;
  rest.forEach((e, k) => {
    if (e.year <= edited.year) at = k + 1;
  });
  rest.splice(at, 0, edited);
  return rest;
}
