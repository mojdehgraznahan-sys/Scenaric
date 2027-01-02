"use client";

// Settings › Project (onboarding v3, design/handoff/2026-12-25/prototype/components/
// v3-settings-project.jsx): everything onboarding collects, editable in one place, in the same
// order — name → time horizon → company → industry (required) → your answers → your story →
// industry research. Every change saves on its own; there's no Save button for the basics.
//
// Industry is never filled in from anywhere but the user's own choice: a project migrated
// without one (0060) shows the required-field error until it's chosen. Viewers see everything
// read-only; the database refuses their writes regardless.
import { Term } from "@/components/term";
import { eg, examplesFor, type HintId } from "@/lib/examples";
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { DUPLICATE_PROJECT_NAME_MESSAGE, isProjectNameTaken } from "@/lib/projects/name";
import { FIELD_LABEL, HorizonCards, INPUT_CLASS, IndustrySelect } from "@/components/project-setup/basics";
import { ResearchPanel } from "@/components/project-setup/research-panel";
import { NarrativeEditor } from "@/components/project-setup/narrative-editor";
import { StoryForcesPrompt, useStoryForcesStatus } from "@/components/project-setup/story-forces-prompt";
import { suggestForces } from "@/lib/actions/ai-suggest-forces";
import { useNavigate } from "@/lib/use-navigate";
import { countAnswered, fill, fillContext, isIndustry, MAX_FOCAL_LENGTH, MIN_FOCAL_LENGTH, QUESTION_SETS, TOTAL_QUESTIONS, type AnswerKey, type Answers, type Horizon } from "@/lib/onboarding/config";
import { getSetupState, type SetupState } from "@/lib/actions/onboarding-v3";
import { useAnswersAutosave, useBasicsAutosave } from "@/components/project-setup/autosave";
import { applyFocalQuestion, getNarrative, startStoryInOwnWords } from "@/lib/actions/narrative";
import type { IndustryResearch } from "@/lib/actions/ai-industry-research";
import type { StoredNarrative } from "@/lib/onboarding/narrative-store";
import type { OrgRole } from "@/lib/supabase/types";
import { FieldError } from "@/components/ui/notice";


function errorText(err: unknown, fallback: string): string {
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/internal|fetch/i.test(m) ? m : fallback;
}

export function SettingsProjectTab({ projectId, orgRole, toast }: { projectId: string | null; orgRole: OrgRole | ""; toast: (message: string) => void }) {
  const store = useStore();
  const readOnly = orgRole === "viewer";
  const [state, setState] = React.useState<SetupState | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [name, setName] = React.useState("");
  // Names are unique within the org (archived projects included); this project's own name is fine.
  const nameTaken = isProjectNameTaken(store.projects || [], name, projectId);
  const [horizon, setHorizon] = React.useState<Horizon>("5-10 years");
  const [company, setCompany] = React.useState("");
  const [industry, setIndustry] = React.useState<string | null>(null);
  // The focal question has its own field (2026-12-27, beta feedback): it used to be editable only
  // inside the story, so a project without a story had no way to set it. Kept in step with the
  // story both ways (applyFocalQuestion writes into the story when there is one).
  const [focal, setFocal] = React.useState("");
  const focalSaved = React.useRef("");
  const [focalStatus, setFocalStatus] = React.useState<"idle" | "saving" | "error">("idle");
  const [answers, setAnswers] = React.useState<Answers>({});
  const [narrative, setNarrative] = React.useState<StoredNarrative | null>(null);
  // Bumped when the story changes outside the editor, so the editor reopens on the new text.
  const [narrativeRev, setNarrativeRev] = React.useState(0);
  const [research, setResearch] = React.useState<IndustryResearch | null>(null);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);
  const [writeNow, setWriteNow] = React.useState(false);
  // "Write it myself" (beta feedback 2027-01-01): an empty story, with guiding placeholders.
  const [startingOwn, setStartingOwn] = React.useState(false);
  const writeItMyself = async () => {
    if (!projectId) return;
    setStartingOwn(true);
    try {
      const blank = await startStoryInOwnWords(projectId);
      setNarrative(blank);
      setNarrativeRev((n) => n + 1);
    } catch (err) {
      console.error("[settings] couldn't start an empty story", err);
      toast("Couldn't start your story. Try again.");
    } finally {
      setStartingOwn(false);
    }
  };

  const [open, setOpen] = React.useState<string | null>(QUESTION_SETS[0].id);
  const [answersError, setAnswersError] = React.useState<string | null>(null);

  // ── Load ──
  const loadedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    loadedFor.current = null;
    setState(null);
    setLoadError(null);
    setWriteNow(false);
    getSetupState(projectId)
      .then((s) => {
        if (cancelled) return;
        setState(s);
        setName(s.basics.name);
        setHorizon(s.basics.horizon);
        setCompany(s.basics.company ?? "");
        setIndustry(s.basics.industry);
        setFocal(s.basics.focalQuestion ?? "");
        focalSaved.current = (s.basics.focalQuestion ?? "").trim();
        setAnswers(s.answers);
        setNarrative(s.narrative);
        setResearch(s.research);
        setSavedAt(null);
        loadedFor.current = projectId;
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorText(err, "Couldn't load the project setup."));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Ask AI's "Use this" on a sharpened focal question writes it into the story; show it here.
  React.useEffect(() => {
    if (!projectId) return;
    const onUpdated = (e: Event) => {
      if ((e as CustomEvent<{ projectId?: string }>).detail?.projectId !== projectId) return;
      getNarrative(projectId)
        .then((n) => {
          setNarrative(n);
          setNarrativeRev((r) => r + 1);
          store.refreshProjects().catch(() => {});
        })
        .catch((err) => console.error("[settings] failed to reload the story", err));
    };
    window.addEventListener("fm:project-settings-updated", onUpdated);
    return () => window.removeEventListener("fm:project-settings-updated", onUpdated);
  }, [projectId, store]);

  // ── Autosave (shared with onboarding: project-setup/autosave.ts) ──
  // Basics save whenever they change and the name is valid; the industry is sent once chosen.
  useBasicsAutosave({
    projectId,
    ready: !!state && loadedFor.current === projectId,
    basics: { name, horizon, company, industry },
    canSave: !readOnly && name.trim().length >= 2 && !nameTaken,
    onSaved: () => {
      setSavedAt(Date.now());
      // Sidebar, top bar and other pages read the project list.
      store.refreshProjects().catch(() => {});
    },
    onError: (err) => toast(errorText(err, "Couldn't save that change. Try again.")),
  });
  const answersAutosave = useAnswersAutosave({
    projectId,
    onSaved: () => {
      setAnswersError(null);
      setSavedAt(Date.now());
    },
    onError: (err) => setAnswersError(errorText(err, "Your last answer didn't save. Keep typing to try again.")),
  });
  const savingAnswers = answersAutosave.saving;
  const setAnswer = (id: AnswerKey, value: string) => {
    if (!projectId || readOnly) return;
    setAnswers((a) => ({ ...a, [id]: value }));
    answersAutosave.queue(id, value);
  };

  const onNarrativeSaved = React.useCallback(
    (n: StoredNarrative) => {
      setNarrative(n);
      // Edited in the story: show the same text in the focal question field.
      const storyFocal = (n.sections?.focal ?? "").trim();
      if (storyFocal && storyFocal !== focalSaved.current) {
        focalSaved.current = storyFocal;
        setFocal(storyFocal);
      }
      setSavedAt(Date.now());
      // The focal question is projects.focal_question — refresh so the rest of the app shows it.
      store.refreshProjects().catch(() => {});
    },
    [store]
  );

  // Save the focal question shortly after typing stops, when it's valid and changed.
  const focalTrim = focal.trim();
  const focalProblem =
    focalTrim.length === 0
      ? "Add your focal question."
      : focalTrim.length < MIN_FOCAL_LENGTH || focalTrim.length > MAX_FOCAL_LENGTH
        ? `The focal question must be ${MIN_FOCAL_LENGTH}–${MAX_FOCAL_LENGTH} characters.`
        : null;
  React.useEffect(() => {
    if (!projectId || readOnly || loadedFor.current !== projectId) return;
    if (focalProblem || focalTrim === focalSaved.current) return;
    const t = setTimeout(async () => {
      setFocalStatus("saving");
      try {
        await applyFocalQuestion(projectId, focalTrim);
        focalSaved.current = focalTrim;
        setFocalStatus("idle");
        setSavedAt(Date.now());
        store.refreshProjects().catch(() => {});
        // The story holds the same question: reload it so its editor shows the new text.
        if (narrative) {
          const n = await getNarrative(projectId);
          setNarrative(n);
          setNarrativeRev((r) => r + 1);
        }
      } catch (err) {
        console.error("[settings] failed to save the focal question", err);
        setFocalStatus("error");
      }
    }, 800);
    return () => clearTimeout(t);
    // narrative is read only to decide whether to reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focalTrim, focalProblem, projectId, readOnly]);

  // Home's focal question bar links to /settings#focal-question: bring the field into view.
  const focalRef = React.useRef<HTMLTextAreaElement>(null);
  const loaded = !!state;
  React.useEffect(() => {
    if (!loaded || typeof window === "undefined" || window.location.hash !== "#focal-question") return;
    focalRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    focalRef.current?.focus();
  }, [loaded]);

  // "Your story has changed" → turn it into suggested forces on Signals (re-checked on each save).
  const navigate = useNavigate();
  const storyStatus = useStoryForcesStatus(projectId, narrative?.updatedAt);
  const [findingForces, setFindingForces] = React.useState(false);
  const findForces = async () => {
    if (!projectId) return;
    setFindingForces(true);
    try {
      await suggestForces(projectId);
      navigate("/signals");
    } catch (err) {
      console.error("[settings] suggest forces failed", err);
      toast("Couldn't suggest signals right now. Try again, or use Suggest signals on the Signals page.");
      setFindingForces(false);
    }
  };

  if (!projectId) return <p className="text-sm text-muted-foreground">Select a project to see its settings.</p>;
  if (loadError) return <p className="text-sm text-danger">{loadError}</p>;
  if (!state) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const ctx = fillContext(horizon);
  const noIndustry = !isIndustry(industry);
  const answered = countAnswered(answers);
  const time = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-ui text-muted-foreground">
          {readOnly ? "Your project setup and onboarding answers. You have view-only access." : "Your project setup and onboarding answers. Changes save automatically."}
        </span>
        {savingAnswers ? (
          <span role="status" className="text-xs text-warning">
            Saving…
          </span>
        ) : (
          savedAt && (
            <span role="status" className="text-xs text-success-strong">
              ✓ Saved · {time}
            </span>
          )
        )}
      </div>

      <label className="block">
        <span className={FIELD_LABEL}>Project name</span>
        <input className={INPUT_CLASS} value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} placeholder={eg(examplesFor(industry).projectName)} />
        {name.trim().length < 2 && (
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

      <label className="block">
        <span className={FIELD_LABEL}>
          <Term id="focal_question">Focal question</Term>
        </span>
        <span className="mb-1.5 block text-xs text-muted-foreground">The one question about the future your strategy has to answer.</span>
        <textarea
          id="focal-question"
          ref={focalRef}
          rows={2}
          className={cn(INPUT_CLASS, "min-h-[56px]")}
          value={focal}
          disabled={readOnly}
          maxLength={MAX_FOCAL_LENGTH + 40}
          onChange={(e) => setFocal(e.target.value)}
          placeholder="e.g. How should we position the business for the next decade?"
        />
        {!readOnly && focalProblem && (
          <FieldError>
            {focalProblem}
          </FieldError>
        )}
        {focalStatus === "saving" && <span className="mt-1 block text-xs text-warning">Saving…</span>}
        {focalStatus === "error" && (
          <FieldError>
            Couldn&apos;t save the focal question. Keep typing to try again.
          </FieldError>
        )}
      </label>

      <HorizonCards
        value={horizon}
        onChange={setHorizon}
        disabled={readOnly}
        legend="Time horizon"
        note={(span) => <>Your scenarios run to {span}. Changing this updates the questions below; your existing scenarios aren&apos;t rebuilt until you ask.</>}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={FIELD_LABEL}>
            Company <span className="font-normal text-muted-foreground">· optional</span>
          </span>
          <input className={INPUT_CLASS} value={company} disabled={readOnly} onChange={(e) => setCompany(e.target.value)} placeholder="Your company's name" />
        </label>
        <IndustrySelect
          id="settings-industry"
          value={industry}
          onChange={setIndustry}
          disabled={readOnly}
          invalid={noIndustry}
          error="Choose an industry. It's required, and research and scenarios depend on it."
        />
      </div>

      <section aria-label="Your answers" className="flex flex-col gap-2 border-t border-hairline pt-[18px]">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">Your answers</div>
            <div className="mt-0.5 text-xs text-muted-foreground">What you told us during onboarding. Your story and scenarios are drawn from these.</div>
          </div>
          <span className="font-mono text-2xs tracking-[0.06em] text-muted-foreground">
            {answered} OF {TOTAL_QUESTIONS} ANSWERED
          </span>
        </div>
        {answersError && (
          <span role="alert" className="text-xs text-danger">
            {answersError}
          </span>
        )}
        {QUESTION_SETS.map((set, i) => {
          const isOpen = open === set.id;
          const count = set.questions.filter((q) => (answers[q.id] ?? "").trim()).length;
          const missing = set.questions.some((q) => !q.opt && !(answers[q.id] ?? "").trim());
          return (
            <div key={set.id} className="overflow-hidden rounded-[10px] border border-border bg-white">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : set.id)}
                className={cn("flex w-full items-center gap-2.5 border-0 px-3.5 py-[11px] text-left", isOpen ? "bg-subtle" : "bg-white")}
              >
                <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md bg-brand-orangeLight text-meta font-bold text-brand-orange700">
                  {i + 1}
                </span>
                <span className="flex-1 text-body font-semibold text-brand-dark">{fill(set.title, ctx)}</span>
                <span className={cn("text-meta", missing ? "text-warning-strong" : "text-muted-foreground")}>
                  {count ? `${count}/${set.questions.length}` : "Not answered"}
                </span>
                <span aria-hidden="true" className={cn("text-meta text-muted-foreground transition-transform", isOpen && "rotate-90")}>
                  ▶
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-col gap-3 px-3.5 pb-3.5 pt-1">
                  {set.questions.map((q) => {
                    const a = (answers[q.id] ?? "").trim();
                    return (
                      <label key={q.id} className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          {fill(q.q, ctx)}
                          {q.opt && <span className="font-normal"> · optional</span>}
                        </span>
                        {readOnly ? (
                          <span className={cn("whitespace-pre-wrap text-body leading-[1.55]", a ? "text-brand-dark" : "italic text-muted-foreground")}>{a || "No answer"}</span>
                        ) : (
                          <textarea
                            className={cn(INPUT_CLASS, q.big ? "min-h-[72px]" : "min-h-[48px]")}
                            rows={q.big ? 3 : 2}
                            value={answers[q.id] ?? ""}
                            placeholder={eg(examplesFor(industry).hints[q.id as HintId])}
                            onChange={(e) => setAnswer(q.id as AnswerKey, e.target.value)}
                          />
                        )}
                      </label>
                    );
                  })}
                  {!readOnly && i === 0 && (
                    <span className="text-meta text-muted-foreground">
                      Saving answers doesn&apos;t rewrite your story. Use &quot;Regenerate narrative&quot; below to update it.
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section aria-label="Your story" className="flex flex-col gap-2.5 border-t border-hairline pt-[18px]">
        <div>
          <div className="text-sm font-semibold">Your story</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Where you stand, what you can&apos;t yet know, and the big question you want answered. Change anything you like; it saves as you type.
          </div>
        </div>
        {narrative || writeNow ? (
          <NarrativeEditor
            key={`${projectId}:${narrativeRev}`}
            projectId={projectId}
            horizon={horizon}
            answers={answers}
            initial={narrative}
            autoGenerate={writeNow}
            hasResearch={!!research}
            onSaved={onNarrativeSaved}
            readOnly={readOnly}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border p-4">
            <span className="text-body text-text-2">
              No story yet. The AI can write one from your answers{noIndustry ? " once you've chosen an industry" : ""}, or you can write it yourself.
            </span>
            {!readOnly && (
              <span className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" disabled={startingOwn} onClick={() => void writeItMyself()}>
                  {startingOwn ? "Opening…" : "Write it myself"}
                </Button>
                <Button variant="primary" size="sm" disabled={noIndustry || !(answers.decision ?? "").trim() || startingOwn} onClick={() => setWriteNow(true)}>
                  <Icons.Sparkle size={12} stroke="#fff" /> Write it with AI
                </Button>
              </span>
            )}
          </div>
        )}
        {narrative && !readOnly && <StoryForcesPrompt status={storyStatus} variant="card" busy={findingForces} onFind={() => void findForces()} />}
      </section>

      <section aria-label="Industry research" className="border-t border-hairline pt-[18px]">
        <ResearchPanel projectId={projectId} industry={isIndustry(industry) ? industry : null} research={research} onResearch={setResearch} inline readOnly={readOnly} />
      </section>
    </div>
  );
}
