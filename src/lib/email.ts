// Server-only. Shared Resend setup for every outbound email (participant invites, weekly digest,
// org member invites) — see RESEND_API_KEY / RESEND_FROM_EMAIL in .env.local.example.
import "server-only";
import { Resend } from "resend";
import { headers } from "next/headers";

// `purpose` only shapes the error message, so a missing key says which feature needed it.
export function getResendClient(purpose: string): Resend {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error(`RESEND_API_KEY is not configured — set it in .env.local (see .env.local.example) to send ${purpose}.`);
  return new Resend(apiKey);
}

export function getFromAddress(purpose: string): string {
  const fromAddress = process.env.RESEND_FROM_EMAIL;
  if (!fromAddress) throw new Error(`RESEND_FROM_EMAIL is not configured — set it in .env.local (see .env.local.example) to send ${purpose}.`);
  return fromAddress;
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Absolute origin of the current request (for links in emails), honouring Vercel's proxy headers.
export function requestOrigin(): string {
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) throw new Error("Cannot determine the app's URL for the email link (no Host header).");
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}
