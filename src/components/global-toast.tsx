"use client";

// The app's one toast (survives page navigation). Shows whatever toast() in lib/toast.ts sends.
import * as React from "react";
import type { Navigate } from "@/lib/use-navigate";
import { onToast, type ToastOpts } from "@/lib/toast";

const { useState, useEffect } = React;

export function GlobalToast({ navigate }: { navigate: Navigate }) {
  const [toast, setToast] = useState<(ToastOpts & { ts: number }) | null>(null);

  useEffect(() => onToast((opts) => setToast({ ...opts, ts: Date.now() })), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.duration || 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;

  const doAction = () => {
    if (toast.action === "open-canvas") navigate("/futures");
    setToast(null);
  };

  return (
    <div role="status" className="fm-toast-in fixed bottom-6 right-6 z-[2000] flex max-w-[420px] items-center gap-3.5 rounded-[9px] bg-brand-dark px-3.5 py-2.5 text-[13px] text-white shadow-[0_12px_30px_rgba(15,23,42,0.22)]">
      <span>{toast.message}</span>
      {toast.actionText && (
        <button onClick={doAction} className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[#FDBA74]">
          {toast.actionText}
        </button>
      )}
    </div>
  );
}
