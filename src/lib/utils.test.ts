import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps an app font size next to a colour", () => {
    expect(cn("text-ui", "text-danger")).toBe("text-ui text-danger");
    expect(cn("text-2xs text-text-3", "text-title")).toBe("text-text-3 text-title");
  });
  it("lets a later size replace an earlier one", () => {
    expect(cn("text-ui", "text-body")).toBe("text-body");
    expect(cn("text-sm", "text-ui")).toBe("text-ui");
  });
});
