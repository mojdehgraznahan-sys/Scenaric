"use client";

// The two-panel layout of the sign-in page (quote on the left, form on the right), for the
// password pages (/forgot-password, /reset-password). Matches auth-form.tsx.
import * as React from "react";
import { Icons } from "@/lib/icons";

export function AuthShell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div data-screen-label={label} className="flex min-h-screen bg-white">
      <div className="relative hidden w-1/2 flex-col bg-brand-dark p-10 text-white min-[901px]:flex">
        <div className="flex items-center gap-2.5">
          <Icons.Logo size={26} reverse />
          <span className="text-sm font-semibold">Scenaric.ai</span>
        </div>
        <div className="flex max-w-[460px] flex-1 flex-col justify-center">
          <blockquote className="m-0 text-[21px] italic leading-[1.5] tracking-[-0.005em] text-white/70">
            &quot;Scenarios are not predictions. They are stories about the future that help us make better decisions today.&quot;
          </blockquote>
          <div className="mt-[22px] font-mono text-[13px] text-white/40">— PETER SCHWARTZ</div>
        </div>
        <div className="text-xs text-white/40">© 2026 Scenaric.ai</div>
      </div>
      <div className="flex flex-1 items-center justify-center bg-white p-10">
        <div className="w-full max-w-[380px]">{children}</div>
      </div>
    </div>
  );
}

/** "Can't find the email?" help, shared by the password pages. */
export function EmailHelp() {
  return (
    <ul className="m-0 mt-1 list-disc pl-5 text-[13px] leading-[1.6] text-muted-foreground">
      <li>It can take a minute to arrive.</li>
      <li>
        Check your <b>Spam</b> or <b>Junk</b> folder, and in Gmail the <b>Promotions</b> and <b>Updates</b> tabs.
      </li>
      <li>Search your mailbox for &quot;Scenaric&quot;.</li>
      <li>If it was in spam, mark it as not spam so future emails arrive normally.</li>
    </ul>
  );
}
