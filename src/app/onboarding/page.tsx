"use client";

// Onboarding v3 (design/handoff/2026-12-25/prototype/components/v3-onboarding.jsx), ported for
// layout, order and copy:
//   1. "Let's set up your project" — name → time horizon → company (optional) → industry
//      (required, no default).
//   2–5. Four question sets told as one story, answers autosaved as the user types.
//   6. "Your story" — the AI-written, editable narrative (NarrativeEditor).
// The industry research panel sits beside every step.
//
// The project is created at "Start the story", and everything is saved server-side as the user
// goes (actions/onboarding-v3.ts), so /onboarding?project=<id> resumes after a refresh, and
// Projects lists an unfinished setup as "Finish setup".
//
// Deliberate departure from the prototype (decided 2026-12-25): the last button drafts driving
// forces ("Find what could shape my future"), not "Build my four futures". The team ranks forces themselves, so onboarding
// ends by saving the project and handing the story's uncertainties to the Signals page as
// suggested forces to review (suggestForces) — never by ranking forces or building futures
// automatically. A second button, "Add my material first" (2026-12-26), goes to the Knowledge
// Base instead and leaves drafting to that page's hand-off banner, so the first forces draw on
// the story and the team's material together.
import { OpenSampleLink } from "@/components/open-sample-link";
import { eg, examplesFor } from "@/lib/examples";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useNavigate } from "@/lib/use-navigate";
import { Bubble, FIELD_LABEL, HorizonCards, INPUT_CLASS, IndustrySelect } from "@/components/project-setup/basics";
import { ResearchPanel } from "@/components/project-setup/research-panel";
import { NarrativeEditor } from "@/components/project-setup/narrative-editor";
import {
  DEFAULT_HORIZON,
  fill,
  fillContext,
  isIndustry,
  isQuestionSetComplete,
  QUESTION_SETS,
  type AnswerKey,
  type Answers,
  type Horizon,
} from "@/lib/onboarding/config";
import { DUPLICATE_PROJECT_NAME_MESSAGE, isProjectNameTaken } from "@/lib/projects/name";
import { AiCreditsBanner } from "@/components/ai-credits-banner";
import { useAnswersAutosave, useBasicsAutosave } from "@/components/project-setup/autosave";
import { completeOnboarding, createSetupProject, getSetupState } from "@/lib/actions/onboarding-v3";
import { draftStrategicChoices } from "@/lib/actions/ai-choices";
import { suggestForces } from "@/lib/actions/ai-suggest-forces";
import type { IndustryResearch } from "@/lib/actions/ai-industry-research";
import type { StoredNarrative } from "@/lib/onboarding/narrative-store";
import { FieldError } from "@/components/ui/notice";

// "Use the example project" / "Fill with example answers" — demo builds only.
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

type Phase = "project" | "story" | "narrative";

function errorText(err: unknown, fallback: string): string {
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/internal|fetch/i.test(m) ? m : fallback;
}

export default function OnboardingPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <React.Suspense fallback={null}>
      <Onboarding />
    </React.Suspense>
  );
}

function Onboarding() {
  const store = useStore();
  const navigate = useNavigate();
  const params = useSearchParams();
  const resumeId = params.get("project");

  const [projectId, setProjectId] = React.useState<string | null>(resumeId);
  const [loading, setLoading] = React.useState(!!resumeId);
  const [name, setName] = React.useState("");
  const [horizon, setHorizon] = React.useState<Horizon>(DEFAULT_HORIZON);
  // Starts as the company given at sign-up (the workspace name); resuming a setup restores its own.
  const [company, setCompany] = React.useState(store.user?.company ?? "");
  const [industry, setIndustry] = React.useState<string | null>(null);
  const [answers, setAnswers] = React.useState<Answers>({});
  const [research, setResearch] = React.useState<IndustryResearch | null>(null);
  const [narrative, setNarrative] = React.useState<StoredNarrative | null>(null);
  const [narrativeKey, setNarrativeKey] = React.useState(0);
  const [phase, setPhase] = React.useState<Phase>("project");
  const [ci, setCi] = React.useState(0);
  const [touched, setTouched] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [draftingForces, setDraftingForces] = React.useState(false);
  // Industry research running beside the steps (started by itself once the project exists).
  const [researching, setResearching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // The signed-in user may load after the first render: fill the company in once it arrives,
  // for a new project only and never over what the user typed.
  const signupCompany = store.user?.company ?? null;
  React.useEffect(() => {
    if (!resumeId && signupCompany) setCompany((c) => c || signupCompany);
  }, [resumeId, signupCompany]);

  // ── Resume ──
  React.useEffect(() => {
    if (!resumeId) return;
    let cancelled = false;
    getSetupState(resumeId)
      .then((s) => {
        if (cancelled) return;
        if (s.completedAt) {
          // Already set up — onboarding isn't the place to edit it any more.
          store.setActiveProjectId(resumeId);
          navigate("/settings");
          return;
        }
        setName(s.basics.name);
        setHorizon(s.basics.horizon);
        setCompany(s.basics.company ?? "");
        setIndustry(s.basics.industry);
        setAnswers(s.answers);
        setResearch(s.research);
        setNarrative(s.narrative);
        if (s.narrative) setPhase("narrative");
        else if (Object.keys(s.answers).length > 0) {
          const firstOpen = QUESTION_SETS.findIndex((set) => !isQuestionSetComplete(set, s.answers));
          setCi(firstOpen === -1 ? QUESTION_SETS.length - 1 : firstOpen);
          setPhase("story");
        } else setPhase("story");
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err, "Couldn't load this setup."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeId]);

  // Names are unique within the org; once created, this setup's own project doesn't count.
  const nameTaken = isProjectNameTaken(store.projects || [], name, projectId);
  const projectOk = name.trim().length >= 2 && !nameTaken && isIndustry(industry);
  const ctx = fillContext(horizon);

  // ── Create the project (at "Start the story", or when research is asked for first) ──
  const creatingRef = React.useRef<Promise<string | null> | null>(null);
  const ensureProject = React.useCallback(async (): Promise<string | null> => {
    if (projectId) return projectId;
    setTouched(true);
    if (!(name.trim().length >= 2 && !nameTaken && isIndustry(industry))) return null;
    if (!creatingRef.current) {
      creatingRef.current = createSetupProject({ name, horizon, company, industry: industry! })
        .then((p) => {
          setProjectId(p.id);
          // Put the id in the URL so a refresh resumes this setup instead of starting a new one.
          window.history.replaceState(null, "", `/onboarding?project=${p.id}`);
          store.refreshProjects().catch(() => {});
          return p.id;
        })
        .finally(() => {
          creatingRef.current = null;
        });
    }
    return creatingRef.current;
  }, [projectId, name, nameTaken, horizon, company, industry, store]);

  // ── Autosave, once the project exists (shared with Settings › Project: project-setup/autosave.ts) ──
  // Onboarding saves the basics only once an industry is chosen; it's required to continue.
  useBasicsAutosave({
    projectId,
    ready: !loading,
    basics: { name, horizon, company, industry },
    canSave: name.trim().length >= 2 && !nameTaken && isIndustry(industry),
    onError: (err) => setError(errorText(err, "Couldn't save the project basics.")),
  });
  const answersAutosave = useAnswersAutosave({
    projectId,
    onError: (err) => setError(errorText(err, "Couldn't save your last answer. It'll retry as you type.")),
  });
  const flush = answersAutosave.flush;
  const setAnswer = (id: AnswerKey, value: string) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    answersAutosave.queue(id, value);
  };

  // ── Navigation between steps ──
  const startStory = async () => {
    setTouched(true);
    if (!projectOk) return;
    setWorking(true);
    setError(null);
    try {
      const id = await ensureProject();
      if (id) setPhase("story");
    } catch (err) {
      setError(errorText(err, "Couldn't create the project. Try again."));
    } finally {
      setWorking(false);
    }
  };
  const next = async () => {
    if (ci < QUESTION_SETS.length - 1) {
      setCi(ci + 1);
      return;
    }
    await flush();
    // "Write my narrative": always a fresh draft from the latest answers (the prototype clears
    // the old one). The editor snapshots any previous story first, so it can still be undone.
    setNarrative(null);
    setNarrativeKey((k) => k + 1);
    setPhase("narrative");
  };

  // Examples follow the chosen industry (src/lib/examples.ts); the DEMO fill buttons use them too.
  const ex = examplesFor(industry);
  const fillProject = () => {
    setName(ex.projectName);
    if (!industry) setIndustry("Energy & Utilities");
  };
  const fillSet = (i: number) => QUESTION_SETS[i].questions.forEach((q) => setAnswer(q.id, ex.hints[q.id].replace(/^\w/, (c) => c.toUpperCase())));

  // Both ways out of onboarding finish the setup the same way.
  const finishSetup = async (id: string) => {
    await completeOnboarding(id);
    await store.refreshProjects();
    store.setActiveProjectId(id);
    // Not awaited, same as the old onboarding: the Matrix's own first-open call covers a
    // draft that fails or hasn't finished.
    draftStrategicChoices(id).catch((err) => console.error("[onboarding] failed to draft strategic choices", err));
  };

  // Primary: draft the story's driving forces now, as proposals to review on Signals.
  const draftForces = async () => {
    if (!projectId) return;
    setWorking(true);
    setError(null);
    try {
      await finishSetup(projectId);
      // Setup is finished: open the next steps now, so the page we go to isn't shown locked.
      await store.refreshStepAccess(projectId);
      // Awaited so they're there when Signals opens; a failure still lets the user in — Signals'
      // own "✦ Suggest forces" can run it again.
      setDraftingForces(true);
      try {
        await suggestForces(projectId);
      } catch (err) {
        console.error("[onboarding] failed to suggest forces", err);
      }
      navigate("/signals");
    } catch (err) {
      setError(errorText(err, "Couldn't finish setting up. Try again."));
      setWorking(false);
    }
  };

  // Secondary: add documents/research first. Forces are deliberately NOT drafted here, so the
  // Knowledge Base's hand-off banner can draft them once, from the story and the material together.
  const addMaterialFirst = async () => {
    if (!projectId) return;
    setWorking(true);
    setError(null);
    try {
      await finishSetup(projectId);
      // Setup is finished: open the next steps now, so the page we go to isn't shown locked.
      await store.refreshStepAccess(projectId);
      navigate("/knowledge");
    } catch (err) {
      setError(errorText(err, "Couldn't finish setting up. Try again."));
      setWorking(false);
    }
  };
  const researchFindings = research?.findings.length ?? 0;

  // ── Layout ──
  const steps = ["Project", ...QUESTION_SETS.map((s) => fill(s.title, ctx)), "Your story"];
  const stepNo = phase === "project" ? 0 : phase === "story" ? ci + 1 : steps.length - 1;
  const set = QUESTION_SETS[ci];
  const story = QUESTION_SETS.slice(0, phase === "story" ? ci : QUESTION_SETS.length).map((s) => ({
    s,
    said: s.questions.map((q) => (answers[q.id] ?? "").trim()).filter(Boolean),
  }));

  return (
    <div data-screen-label="Onboarding v3" className="flex min-h-screen flex-col bg-background">
      <AiCreditsBanner />
      <div className="flex items-center border-b border-border bg-white px-8 py-3.5">
        <div className="flex items-center gap-2.5">
          <Icons.Logo size={26} />
          <span className="text-sm font-semibold">Scenaric.ai</span>
        </div>
        <button type="button" onClick={() => navigate("/projects")} className="ml-auto mr-4 border-0 bg-transparent text-body text-muted-foreground hover:text-brand-dark">
          {projectId ? "Finish later" : "Cancel"}
        </button>
        <div className="font-mono text-body text-muted-foreground">
          About 8 minutes · {stepNo + 1} of {steps.length}
        </div>
      </div>
      <div className="h-1 bg-border">
        <div className="h-full bg-brand-orange transition-[width] duration-300" style={{ width: `${((stepNo + 1) / steps.length) * 100}%` }} />
      </div>

      <div className="flex flex-1 justify-center px-6 py-9">
        <div className="grid w-full max-w-[1000px] items-start gap-[26px] rounded-[20px] border border-border bg-white p-8 shadow-card lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-w-0 flex-col gap-3.5">
            <ol aria-label="Progress" className="m-0 flex list-none gap-1.5 p-0">
              {steps.map((s, i) => (
                <li key={s} aria-current={i === stepNo ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className={cn("h-[3px] rounded-sm", i < stepNo ? "bg-[#15803D]" : i === stepNo ? "bg-brand-orange" : "bg-border")} />
                  <div
                    className={cn(
                      "truncate font-mono text-[9.5px] tracking-[0.06em]",
                      i === stepNo ? "text-brand-orange700" : i < stepNo ? "text-success-strong" : "text-muted-foreground"
                    )}
                  >
                    {s.toUpperCase()}
                  </div>
                </li>
              ))}
            </ol>

            {loading && <p className="text-sm text-muted-foreground">Loading your setup…</p>}

            {!loading && phase === "project" && (
              <>
                <div>
                  <h1 className="mb-1.5 text-[25px] font-semibold tracking-[-0.02em]">Let&apos;s set up your project</h1>
                  <p className="m-0 text-sm leading-[1.5] text-muted-foreground">
                    A few basics first. Then we&apos;ll walk through your situation as a short story, and the AI will turn it into a narrative you can edit.
                  </p>
                  <OpenSampleLink className="mt-1.5">Not sure where to start? Explore a finished sample project →</OpenSampleLink>
                </div>
                <label className="block">
                  <span className={FIELD_LABEL}>Project name</span>
                  <input
                    className={cn(INPUT_CLASS, ((touched && name.trim().length < 2) || nameTaken) && "border-danger-hover")}
                    aria-invalid={(touched && name.trim().length < 2) || nameTaken}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={eg(ex.projectName)}
                  />
                  {touched && name.trim().length < 2 && (
                    <FieldError>
                      Give the project a name.
                    </FieldError>
                  )}
                  {nameTaken && (
                    <FieldError>
                      {DUPLICATE_PROJECT_NAME_MESSAGE}
                    </FieldError>
                  )}
                </label>
                <HorizonCards
                  value={horizon}
                  onChange={setHorizon}
                  legend="How far ahead should your scenarios look?"
                  note={(span) => <>Your scenarios will run to {span}. Long enough for things to change; short enough to act on.</>}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className={FIELD_LABEL}>
                      Company <span className="font-normal text-muted-foreground">· optional</span>
                    </span>
                    <input className={INPUT_CLASS} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your company's name" />
                  </label>
                  <IndustrySelect value={industry} onChange={setIndustry} invalid={touched && !industry} error="Choose an industry to continue." />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" aria-disabled={!projectOk} className={cn(!projectOk && "opacity-50")} disabled={working} onClick={startStory}>
                    {working ? "Saving…" : "Start the story"} <Icons.ArrowRight size={12} />
                  </Button>
                  {DEMO && (
                    <Button variant="ghost" size="sm" onClick={fillProject}>
                      Use the example project
                    </Button>
                  )}
                  {!projectOk && <span className="text-xs text-muted-foreground">Project name and industry are required.</span>}
                </div>
              </>
            )}

            {!loading && phase !== "project" && story.length > 0 && (
              <details open={phase === "story"} className="rounded-xl border border-hairline bg-subtle px-3 py-2.5">
                <summary className="cursor-pointer text-ui font-semibold text-text-2">Your story so far</summary>
                <div className="mt-2.5 flex flex-col gap-2.5">
                  {story.map(({ s, said }) => (
                    <div key={s.id} className="flex flex-col gap-0.5">
                      <span className="font-mono text-meta tracking-[0.06em] text-[#9A3412]">{fill(s.title, ctx).toUpperCase()}</span>
                      <span className="text-ui leading-[1.5] text-text-1">{said.join(" · ") || "Skipped"}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {!loading && phase === "story" && set && (
              <Bubble from="ai">
                <div className="mb-1 font-mono text-meta tracking-[0.06em] text-brand-orange700">
                  {ci + 1} OF {QUESTION_SETS.length} · {fill(set.title, ctx).toUpperCase()}
                </div>
                <div className="mb-1 leading-[1.55]">{fill(set.intro, ctx)}</div>
                <div className="mb-3 text-meta text-[#9A3412]">Feeds: {set.feeds}</div>
                <div className="flex flex-col gap-3">
                  {set.questions.map((q) => (
                    <label key={q.id} className="block">
                      <span className="mb-1 block text-body font-medium leading-[1.45] text-[#7C2D12]">
                        {fill(q.q, ctx)}
                        {q.opt && <span className="font-normal text-[#78716C]"> · optional</span>}
                      </span>
                      {q.big ? (
                        <textarea
                          rows={2}
                          className={cn(INPUT_CLASS, "min-h-[62px] rounded-xl p-[11px] leading-[1.55]")}
                          placeholder={eg(ex.hints[q.id])}
                          value={answers[q.id] ?? ""}
                          onChange={(e) => setAnswer(q.id, e.target.value)}
                        />
                      ) : (
                        <input className={INPUT_CLASS} placeholder={eg(ex.hints[q.id])} value={answers[q.id] ?? ""} onChange={(e) => setAnswer(q.id, e.target.value)} />
                      )}
                    </label>
                  ))}
                </div>
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => (ci ? setCi(ci - 1) : setPhase("project"))}>
                    ← Back
                  </Button>
                  <Button variant="primary" size="sm" disabled={!isQuestionSetComplete(set, answers)} onClick={next}>
                    {ci < QUESTION_SETS.length - 1 ? "Continue" : "Write my narrative"} <Icons.ArrowRight size={12} />
                  </Button>
                  {DEMO && (
                    <Button variant="ghost" size="sm" onClick={() => fillSet(ci)}>
                      Fill with example answers
                    </Button>
                  )}
                </div>
              </Bubble>
            )}

            {!loading && phase === "narrative" && projectId && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => {
                    setCi(QUESTION_SETS.length - 1);
                    setPhase("story");
                  }}
                >
                  ← Change my answers
                </Button>
                <NarrativeEditor
                  key={narrativeKey}
                  projectId={projectId}
                  horizon={horizon}
                  answers={answers}
                  initial={narrative}
                  autoGenerate
                  hasResearch={!!research}
                  onSaved={setNarrative}
                  build={{
                    label: "Find what could shape my future",
                    body: "Next, the AI picks out the big unknowns in your story: things that could go one way or another, and would change how your future turns out. You decide which ones matter most, and they become the building blocks of your possible futures.",
                    busy: working,
                    busyLabel: draftingForces ? (researching ? "Finishing your industry research…" : "Finding what could shape your future…") : undefined,
                    onBuild: draftForces,
                    secondary: {
                      label: "Add my material first",
                      hint:
                        researchFindings > 0
                          ? `Your industry research found ${researchFindings} thing${researchFindings === 1 ? "" : "s"} worth a look. Review ${researchFindings === 1 ? "it" : "them"}, and add any reports, articles or notes you have, so the AI can use them too.`
                          : "Have reports, articles or notes on this? Add them first, so the AI can use them too.",
                      onClick: addMaterialFirst,
                    },
                  }}
                />
              </>
            )}

            {error && (
              <span role="alert" className="text-ui text-danger">
                {error}
              </span>
            )}
          </div>

          <ResearchPanel
            projectId={projectId}
            industry={industry}
            research={research}
            onResearch={setResearch}
            ensureProject={ensureProject}
            autoStart={!loading && phase !== "project"}
            onBusyChange={setResearching}
          />
        </div>
      </div>
    </div>
  );
}
