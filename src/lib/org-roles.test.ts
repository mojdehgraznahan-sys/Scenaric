import { describe, expect, it } from "vitest";
import { canManageMembers, canWrite, isOrgRole, membershipErrorMessage, normalizeInviteEmail, wouldLeaveNoOwner } from "./org-roles";
import { generateInviteToken, hashInviteToken, inviteExpiry } from "./invite-token";

describe("roles", () => {
  it("recognises only the three org roles", () => {
    expect(isOrgRole("owner")).toBe(true);
    expect(isOrgRole("viewer")).toBe(true);
    expect(isOrgRole("admin")).toBe(false);
    expect(isOrgRole(undefined)).toBe(false);
  });

  it("lets owners and editors write, only owners manage members", () => {
    expect(canWrite("owner")).toBe(true);
    expect(canWrite("editor")).toBe(true);
    expect(canWrite("viewer")).toBe(false);
    expect(canWrite("")).toBe(false);
    expect(canManageMembers("owner")).toBe(true);
    expect(canManageMembers("editor")).toBe(false);
  });
});

describe("normalizeInviteEmail", () => {
  it("trims and lowercases valid emails", () => {
    expect(normalizeInviteEmail("  Ana@Example.COM ")).toBe("ana@example.com");
  });
  it("rejects malformed input", () => {
    expect(normalizeInviteEmail("ana")).toBeNull();
    expect(normalizeInviteEmail("ana@")).toBeNull();
    expect(normalizeInviteEmail("a b@c.com")).toBeNull();
  });
});

describe("wouldLeaveNoOwner", () => {
  const members = [
    { id: "a", role: "owner" as const },
    { id: "b", role: "editor" as const },
  ];
  it("blocks demoting or removing the only owner", () => {
    expect(wouldLeaveNoOwner(members, "a", "editor")).toBe(true);
    expect(wouldLeaveNoOwner(members, "a", null)).toBe(true);
  });
  it("allows it when another owner remains", () => {
    expect(wouldLeaveNoOwner([...members, { id: "c", role: "owner" }], "a", "viewer")).toBe(false);
  });
  it("ignores non-owners and no-op owner changes", () => {
    expect(wouldLeaveNoOwner(members, "b", null)).toBe(false);
    expect(wouldLeaveNoOwner(members, "a", "owner")).toBe(false);
  });
});

describe("membershipErrorMessage", () => {
  it("maps RPC exception codes to readable text", () => {
    expect(membershipErrorMessage({ message: "last_owner" })).toMatch(/at least one owner/);
  });
  it("returns null for anything unknown", () => {
    expect(membershipErrorMessage({ message: "duplicate key value" })).toBeNull();
    expect(membershipErrorMessage("oops")).toBeNull();
  });
});

describe("invite tokens", () => {
  it("generates URL-safe, unique tokens", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("hashes to the same lowercase sha256 hex as public.invite_token_hash()", () => {
    // select encode(sha256(convert_to('abc', 'UTF8')), 'hex');
    expect(hashInviteToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("expires seven days out", () => {
    expect(inviteExpiry(new Date("2026-01-01T00:00:00Z"))).toBe("2026-01-08T00:00:00.000Z");
  });
});
