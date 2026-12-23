// Server-side invite tokens. The raw token only ever travels in the emailed link; the database
// stores sha256(token) as lowercase hex, which must match public.invite_token_hash() in
// 0057_roles_invites_super_admin.sql: encode(sha256(convert_to(token, 'UTF8')), 'hex').
import { createHash, randomBytes } from "node:crypto";

export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export const INVITE_TTL_DAYS = 7;

export function inviteExpiry(from: Date = new Date()): string {
  return new Date(from.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}
