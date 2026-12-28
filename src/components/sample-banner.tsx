"use client";

// Shown on every page while the read-only sample project (Kettlebrook Coffee) is open: what it
// is, and "Make my own copy", which copies it into your workspace, editable, and opens the copy.
import * as React from "react";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { copySampleProject } from "@/lib/actions/sample";

export function SampleBanner() {
  const store = useStore();
  const navigate = useNavigate();
  const [copying, setCopying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const copy = async () => {
    setCopying(true);
    setError(null);
    try {
      const { projectId } = await copySampleProject();
      await store.refreshProjects();
      store.setActiveProjectId(projectId);
      navigate("/home");
    } catch (err) {
      const msg = err instanceof Error && err.message.length < 200 ? err.message : "";
      setError(msg || "Couldn't make the copy. Try again in a moment.");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-brand-orange100 bg-brand-orangeLight px-4 py-2 text-[12.5px] text-brand-orange700">
      <span className="rounded bg-brand-orange700 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em] text-white">Sample</span>
      <span className="min-w-0 flex-1">
        You&apos;re viewing a finished sample project, <b className="font-semibold">Kettlebrook Coffee</b>. It&apos;s read-only, and the evidence in it is illustrative.
      </span>
      {error && <span className="text-[#B91C1C]">{error}</span>}
      <button
        onClick={() => void copy()}
        disabled={copying}
        className="rounded-md bg-brand-orange700 px-2.5 py-1 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {copying ? "Copying…" : "Make my own copy"}
      </button>
    </div>
  );
}
