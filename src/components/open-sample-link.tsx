"use client";

// "See a finished example": opens the read-only sample project (Kettlebrook Coffee) on Home.
// Renders nothing when the sample hasn't been created yet, or is already open.
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";

export function OpenSampleLink({ children, className }: { children: React.ReactNode; className?: string }) {
  const store = useStore();
  const navigate = useNavigate();
  const sample = store.sampleProject;
  if (!sample || store.isSampleProject) return null;
  return (
    <button
      type="button"
      onClick={() => {
        store.setActiveProjectId(sample.id);
        navigate("/home");
      }}
      className={cn("text-[12.5px] font-medium text-brand-orange700 hover:underline", className)}
    >
      {children}
    </button>
  );
}
