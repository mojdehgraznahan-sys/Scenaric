// Placeholder for /privacy and /terms until the real texts are written (2026-12-27). The
// landing page footer used to link nowhere; this at least says where things stand and how to
// ask. Replace the body with the final policy text.
import Link from "next/link";
import { Icons } from "@/lib/icons";

export function LegalPlaceholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <nav className="flex h-14 items-center border-b border-border bg-white px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <Icons.Logo size={26} />
          <span className="text-title-sm font-semibold">Scenaric.ai</span>
        </Link>
      </nav>
      <main className="mx-auto max-w-[720px] px-5 py-14 sm:px-8">
        <h1 className="mb-4 text-[32px] font-semibold tracking-[-0.02em]">{title}</h1>
        <div className="flex flex-col gap-3 text-title-sm leading-[1.6] text-text-1">{children}</div>
        <p className="mt-8 text-[14px] text-muted-foreground">
          Questions in the meantime? Ask through the{" "}
          <Link href="/#early-access" className="font-medium text-brand-orange700 underline-offset-2 hover:underline">
            form on our home page
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
