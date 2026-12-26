"use client";

// "Claude credits have run out" — an app-wide banner (app shell and onboarding).
//
// Why a banner rather than each feature's own error message: in production Next.js replaces a
// server action's error message with a generic one, so most AI features can only say "couldn't
// generate, try again". The server records the real reason in ai_service_status (see
// src/lib/ai/credits.ts), and this banner shows it.
//
// When it checks: on load, when the window regains focus, every few minutes, and right after any
// server action or /api request fails, so the banner appears as soon as an AI feature fails.
import * as React from "react";
import { getAiServiceStatus } from "@/lib/actions/ai-status";
import { AI_CREDITS_EXHAUSTED_DETAIL, AI_CREDITS_EXHAUSTED_TITLE } from "@/lib/ai/credits";

const RECHECK_MS = 5 * 60 * 1000;
const DISMISS_KEY = "scenaric.aiCreditsBanner.dismissedFor";

// ── Failed-request watcher: one fetch wrapper for the whole page, shared by every banner. ──
const failureListeners = new Set<() => void>();
let fetchWatched = false;

function isAppRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  try {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (headers.has("Next-Action")) return true; // a server action
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    return url.origin === window.location.origin && url.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

function watchFailedRequests() {
  if (fetchWatched || typeof window === "undefined") return;
  fetchWatched = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    if (!res.ok && isAppRequest(input, init)) failureListeners.forEach((fn) => fn());
    return res;
  };
}

export function AiCreditsBanner() {
  const [exhaustedAt, setExhaustedAt] = React.useState<string | null>(null);
  const [dismissedFor, setDismissedFor] = React.useState<string | null>(null);
  const checking = React.useRef(false);
  const pending = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const check = React.useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const { creditsExhaustedAt } = await getAiServiceStatus();
      setExhaustedAt(creditsExhaustedAt);
    } catch {
      // Status is best effort; leave the banner as it was.
    } finally {
      checking.current = false;
    }
  }, []);

  React.useEffect(() => {
    try {
      setDismissedFor(window.sessionStorage.getItem(DISMISS_KEY));
    } catch {}
    check();

    // Debounced: a failing page can fire several requests at once.
    const onFailure = () => {
      if (checking.current) return; // the status check itself failing must not loop
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(check, 400);
    };
    watchFailedRequests();
    failureListeners.add(onFailure);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    const timer = setInterval(check, RECHECK_MS);
    return () => {
      failureListeners.delete(onFailure);
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
      if (pending.current) clearTimeout(pending.current);
    };
  }, [check]);

  if (!exhaustedAt || dismissedFor === exhaustedAt) return null;

  const since = new Date(exhaustedAt);
  const sinceLabel = since.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div role="alert" className="flex items-start gap-3 border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-[12.5px] text-[#991B1B]">
      <span aria-hidden="true" className="mt-px font-semibold">
        ⚠
      </span>
      <span className="flex-1">
        <span className="font-semibold">{AI_CREDITS_EXHAUSTED_TITLE}</span> {AI_CREDITS_EXHAUSTED_DETAIL}{" "}
        <span className="text-[#B91C1C]/80">Since {sinceLabel}.</span>
      </span>
      <button
        onClick={() => {
          setDismissedFor(exhaustedAt);
          try {
            window.sessionStorage.setItem(DISMISS_KEY, exhaustedAt);
          } catch {}
        }}
        aria-label="Dismiss"
        className="rounded px-1.5 text-[#991B1B]/70 hover:bg-[#FEE2E2] hover:text-[#991B1B]"
      >
        ×
      </button>
    </div>
  );
}
