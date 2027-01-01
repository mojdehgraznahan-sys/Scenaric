import { describe, expect, it } from "vitest";
import { strongestEvent, type EventCandidate } from "./strongest-event";

const ev = (id: string, impact: number | null, status: EventCandidate["status"] = "possible", extra: Partial<EventCandidate> = {}): EventCandidate => ({
  id,
  title: id,
  status,
  impact,
  side: "a",
  ...extra,
});

describe("strongestEvent", () => {
  it("prefers a chosen headline over a higher-impact event", () => {
    expect(strongestEvent([ev("big", 5), ev("headline", 2)], new Set(["headline"]))?.id).toBe("headline");
  });
  it("otherwise takes the highest impact", () => {
    expect(strongestEvent([ev("low", 1), ev("high", 4), ev("none", null)], new Set())?.id).toBe("high");
  });
  it("breaks a tie in favour of one that has happened", () => {
    expect(strongestEvent([ev("could", 3), ev("did", 3, "observed")], new Set())?.id).toBe("did");
  });
  it("keeps the first of true equals, so the pick is stable", () => {
    expect(strongestEvent([ev("first", 3), ev("second", 3)], new Set())?.id).toBe("first");
  });
  it("leaves wildcards out, and returns null when nothing is left", () => {
    expect(strongestEvent([ev("wild", 5, "possible", { wildcard: true })], new Set())).toBeNull();
    expect(strongestEvent([], new Set())).toBeNull();
  });
});
