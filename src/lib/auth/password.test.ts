import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from "./password";

describe("newPasswordProblem", () => {
  it("needs the minimum length", () => {
    expect(newPasswordProblem("abc", "abc")).toMatch(String(MIN_PASSWORD_LENGTH));
  });
  it("needs both entries to match", () => {
    expect(newPasswordProblem("abcdef", "abcdeg")).toMatch(/match/);
  });
  it("accepts a long enough, matching password", () => {
    expect(newPasswordProblem("abcdef", "abcdef")).toBeNull();
  });
});
