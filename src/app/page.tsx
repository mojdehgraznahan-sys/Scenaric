"use client";

// Landing (marketing) page. Revised 2026-12-27 from beta feedback:
//   * No placeholder customer logos (they were made-up names).
//   * Beta: "Request early access" (form → early_access_requests, 0073) instead of "Start
//     planning free"; no Pricing link until there are plans.
//   * Signed-in visitors see "Open app" instead of Sign in / Get started.
//   * The steps match the app's own pages (STEPS / STEP_PAGE_COPY in step-tracker.ts).
//   * Works on phones; footer links go somewhere.
import * as React from "react";
import Link from "next/link";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useNavigate } from "@/lib/use-navigate";
import { createClient } from "@/lib/supabase/client";
import { requestEarlyAccess } from "@/lib/actions/early-access";
import { STEP_PAGE_COPY, STEPS } from "@/lib/step-tracker";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#early-access", label: "Early access" },
];

const FEATURES = [
  {
    icon: <Icons.Radio size={20} />,
    title: "Find the signals",
    body: "Collect the signals that could shape your future from your own documents, interviews and the news, and the events that pull each one either way.",
  },
  {
    icon: <Icons.Layers size={20} />,
    title: "Build four futures",
    body: "Pick the two most uncertain, most important signals. They give you four distinct futures, each written as a story from your target year.",
  },
  {
    icon: <Icons.Eye size={20} />,
    title: "See which one is arriving",
    body: "A weekly news scan checks the events in each future's chain. Every change cites its source, so you see which future the evidence is moving toward.",
  },
];

// The app's own steps, in order (STEPS in step-tracker.ts): the same 7 the Home tracker counts.
// Storyline is part of the Futures step, not a step of its own.
const HOW_STEPS: { title: string; body: string }[] = STEPS.map((s) =>
  s.id === "focal_question"
    ? { title: "Focal question", body: "Agree the one question about the future your strategy has to answer." }
    : s.id === "futures"
      ? { title: STEP_PAGE_COPY.futures.title, body: `${STEP_PAGE_COPY.futures.does} Then walk each one back to today on the Storyline.` }
      : { title: STEP_PAGE_COPY[s.id].title, body: STEP_PAGE_COPY[s.id].does }
);

const APP_HOME = "/home";

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function Landing() {
  const navigate = useNavigate();
  // null until we know, so signed-in visitors don't see "Sign in" flash first.
  const [signedIn, setSignedIn] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth
      .getSession()
      .then(({ data }) => setSignedIn(!!data.session))
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <div data-screen-label="Landing" className="min-h-screen bg-white">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 flex h-14 items-center gap-2 border-b border-border bg-white px-4 sm:px-8">
        <div className="flex items-center gap-2">
          <Icons.Logo size={26} />
          <span className="text-title-sm font-semibold">Scenaric.ai</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden items-center md:flex">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="px-3.5 py-2 text-body font-medium text-muted-foreground hover:text-brand-dark">
                {l.label}
              </a>
            ))}
          </div>
          {signedIn === true && (
            <Button variant="primary" size="sm" onClick={() => navigate(APP_HOME)}>
              Open app <Icons.ArrowRight size={14} />
            </Button>
          )}
          {signedIn === false && (
            <>
              <button onClick={() => navigate("/login")} className="cursor-pointer px-3 py-2 text-body font-medium">
                Sign in
              </button>
              <Button variant="primary" size="sm" onClick={() => scrollTo("early-access")}>
                Request early access
              </Button>
            </>
          )}
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-brand-dark px-5 pb-20 pt-16 text-center text-white sm:px-8 sm:pb-28 sm:pt-24">
        <div className="mx-auto max-w-[880px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.08] px-3.5 py-1.5 text-xs tracking-[0.02em] text-white/85">
            <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-brand-orange" />
            <span>
              Inspired by <em className="font-medium not-italic">The Art of the Long View</em> by Peter Schwartz
            </span>
          </div>
          <h1 className="my-5 mt-7 text-[42px] font-semibold leading-[1.04] tracking-[-0.035em] [text-wrap:balance] sm:text-[60px] lg:text-[76px]">
            Shape your future
            <br />
            with confidence
          </h1>
          <p className="mx-auto mb-9 max-w-[620px] text-[17px] leading-[1.55] text-white/55 sm:text-[19px]">
            AI-assisted scenario planning, following the method set out in <em className="not-italic">The Art of the Long View</em>. Build a strategy that holds
            up whichever future arrives.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {signedIn ? (
              <Button variant="primary" size="lg" onClick={() => navigate(APP_HOME)}>
                Open app <Icons.ArrowRight size={16} />
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={() => scrollTo("early-access")}>
                Request early access <Icons.ArrowRight size={16} />
              </Button>
            )}
            <Button variant="onInk" size="lg" onClick={() => scrollTo("how")}>
              See how it works
            </Button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-14 bg-white px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-[1080px]">
          <div className="mb-12 text-center sm:mb-14">
            <div className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-brand-orange">THE METHOD</div>
            <h2 className="mb-3.5 text-[30px] font-semibold tracking-[-0.02em] sm:text-[40px]">A proven method, made interactive</h2>
            <p className="mx-auto max-w-[580px] text-base text-muted-foreground">
              Scenario planning helped Shell prepare for the oil shocks of the 1970s. Scenaric brings the same discipline to your team, with AI as your
              analyst.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-border bg-card p-7 shadow-card">
                <div className="mb-[18px] inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-brand-orangeLight text-brand-orange">{f.icon}</div>
                <h3 className="mb-1.5 text-[17px] font-semibold tracking-[-0.01em]">{f.title}</h3>
                <p className="text-sm leading-[1.55] text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: the app's own steps */}
      <section id="how" className="scroll-mt-14 bg-bg px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-[1080px]">
          <div className="mb-12 text-center">
            <h2 className="mb-3 text-[26px] font-semibold tracking-[-0.02em] sm:text-[32px]">From one question to a strategy, in {HOW_STEPS.length} steps</h2>
            <p className="text-muted-foreground">Each step is a page in the app, in this order.</p>
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_STEPS.map((s, i) => (
              <div key={s.title} className="flex flex-col gap-2 rounded-xl border border-border bg-white px-5 py-[18px]">
                <span className="flex items-center gap-3">
                  <span className="inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-brand-orange font-mono text-xs font-semibold text-white">
                    {i + 1}
                  </span>
                  <span className="text-sm font-semibold">{s.title}</span>
                </span>
                <span className="text-body leading-[1.5] text-muted-foreground">{s.body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Early access */}
      <section id="early-access" className="scroll-mt-14 bg-brand-dark px-5 py-16 text-white sm:px-8 sm:py-20">
        <div className="mx-auto max-w-[620px]">
          {signedIn ? (
            <div className="text-center">
              <h2 className="mb-4 text-[28px] font-semibold tracking-[-0.02em] sm:text-[36px]">You&apos;re already in</h2>
              <Button variant="primary" size="lg" onClick={() => navigate(APP_HOME)}>
                Open app <Icons.ArrowRight size={16} />
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-8 text-center">
                <h2 className="mb-3 text-[28px] font-semibold tracking-[-0.02em] sm:text-[36px]">Request early access</h2>
                <p className="text-title-sm leading-[1.55] text-white/60">
                  Scenaric is in beta with a small group of strategy teams. Leave your details and we&apos;ll be in touch. Questions? Use the same form.
                </p>
              </div>
              <EarlyAccessForm />
            </>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] bg-brand-dark px-5 py-8 text-white/50 sm:px-8">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Icons.Logo size={22} reverse />
            <span className="text-body">© {new Date().getFullYear()} Scenaric.ai</span>
          </div>
          <div className="flex gap-[22px] text-body">
            <Link href="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms
            </Link>
            <a href="#early-access" className="hover:text-white">
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function EarlyAccessForm() {
  const [fields, setFields] = React.useState({ name: "", email: "", company: "", role: "", message: "", website: "" });
  const [state, setState] = React.useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = React.useState<string | null>(null);
  const set = (k: keyof typeof fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFields((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      const res = await requestEarlyAccess(fields);
      if (res.ok) setState("sent");
      else {
        setError(res.error);
        setState("idle");
      }
    } catch {
      setError("Couldn't send your request. Try again.");
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <div role="status" className="rounded-xl border border-white/10 bg-white/[0.06] p-6 text-center">
        <div className="text-[17px] font-semibold">Thanks, {fields.name.trim().split(" ")[0]}.</div>
        <div className="mt-1.5 text-[14px] text-white/60">We&apos;ll be in touch at {fields.email.trim()}.</div>
      </div>
    );
  }

  const label = "mb-1.5 block text-[12px] font-medium text-white/70";
  const input = "border-white/15 bg-white/[0.06] text-white placeholder:text-white/30";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <label>
          <span className={label}>Name</span>
          <Input required value={fields.name} onChange={set("name")} autoComplete="name" className={input} />
        </label>
        <label>
          <span className={label}>Work email</span>
          <Input required type="email" value={fields.email} onChange={set("email")} autoComplete="email" className={input} />
        </label>
        <label>
          <span className={label}>
            Company <span className="font-normal text-white/40">· optional</span>
          </span>
          <Input value={fields.company} onChange={set("company")} autoComplete="organization" className={input} />
        </label>
        <label>
          <span className={label}>
            Role <span className="font-normal text-white/40">· optional</span>
          </span>
          <Input value={fields.role} onChange={set("role")} autoComplete="organization-title" className={input} />
        </label>
      </div>
      <label>
        <span className={label}>
          What would you use it for, or what&apos;s your question? <span className="font-normal text-white/40">· optional</span>
        </span>
        <Textarea rows={3} value={fields.message} onChange={set("message")} className={input} />
      </label>
      {/* Honeypot: hidden from people, filled in by bots (requestEarlyAccess ignores those). */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={fields.website} onChange={set("website")} className="hidden" aria-hidden="true" />
      {error && (
        <div role="alert" className="rounded-md border border-danger-border/40 bg-[#7F1D1D]/40 px-3 py-2 text-body text-danger-border">
          {error}
        </div>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={state === "sending"} className="self-center">
        {state === "sending" ? "Sending…" : "Request early access"}
      </Button>
    </form>
  );
}
