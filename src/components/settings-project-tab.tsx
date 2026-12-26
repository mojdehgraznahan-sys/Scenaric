"use client";

// Settings › Project (onboarding v3, design/handoff/2026-12-25/prototype/components/
// v3-settings-project.jsx): everything onboarding collects, editable in one place, in the same
// order — name → time horizon → company → industry (required) → your answers → your story →
// industry research. Every change saves on its own; there's no Save button for the basics.
//
// Industry is never filled in from anywhere but the user's own choice: a project migrated
// without one (0060) shows the required-field error until it's chosen. Viewers see everything
// read-only; the database refuses their writes regardless.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { DUPLICATE_PROJECT_NAME_MESSAGE, isProjectNameTaken } from "@/lib/projects/name";
import { FIELD_LABEL, HorizonCards, INPUT_CLASS, IndustrySelect } from "@/components/project-setup/basics";
import { ResearchPanel } from "@/components/project-setup/research-panel";
import { NarrativeEditor } from "@/components/project-setup/narrative-editor";
import { countAnswered, fill, fillContext, isIndustry, QUESTION_SETS, TOTAL_QUESTIONS, type AnswerKey, type Answers, type Horizon } from "@/lib/onboarding/config";
import { getSetupState, saveAnswers, updateProjectBasics, type SetupState } from "@/lib/actions/onboarding-v3";
import { getNarrative } from "@/lib/actions/narrative";
import type { IndustryResearch } from "@/lib/actions/ai-industry-research";
import type { StoredNarrative } from "@/lib/onboarding/narrative-store";
import type { OrgRole } from "@/lib/supabase/types";

const SAVE_DEBOUNCE_MS = 500;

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
  const [answers, setAnswers] = React.useState<Answers>({});
  const [narrative, setNarrative] = React.useState<StoredNarrative | null>(null);
  // Bumped when the story changes outside the editor, so the editor reopens on the new text.
  const [narrativeRev, setNarrativeRev] = React.useState(0);
  const [research, setResearch] = React.useState<IndustryResearch | null>(null);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);
  const [writeNow, setWriteNow] = React.useState(false);

  const [open, setOpen] = React.useState<string | null>(QUESTION_SETS[0].id);
  const [savingAnswers, setSavingAnswers] = React.useState(false);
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

  // ── Basics autosave (500 ms) ──
  const lastSaved = React.useRef<string>("");
  React.useEffect(() => {
    if (!projectId || loadedFor.current !== projectId || readOnly) return;
    const snapshot = JSON.stringify({ name, horizon, company, industry });
    if (!lastSaved.current) {
      lastSaved.current = snapshot; // the values just loaded — nothing to save
      return;
    }
    if (snapshot === lastSaved.current || name.trim().length < 2 || nameTaken) return;
    const t = setTimeout(async () => {
      try {
        await updateProjectBasics(projectId, {
          name,
          horizon,
          company,
          // Industry is only ever sent once the user has chosen one; it can't be cleared.
          ...(isIndustry(industry) ? { industry } : {}),
        });
        lastSaved.current = snapshot;
        setSavedAt(Date.now());
        // Sidebar, top bar and other pages read the project list.
        store.refreshProjects().catch(() => {});
      } catch (err) {
        toast(errorText(err, "Couldn't save that change — try again."));
      }
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [projectId, readOnly, name, horizon, company, industry, nameTaken, store, toast, state]);
  React.useEffect(() => {
    lastSaved.current = "";
  }, [projectId]);

  // ── Answers: autosave 500 ms after typing stops (same as onboarding) ──
  // Only changed keys are sent. On failure the text stays where it is and the next keystroke
  // retries — nothing the user typed is thrown away. Anything pending is saved before the
  // project changes or the page closes.
  const pendingAnswers = React.useRef<{ projectId: string | null; patch: Answers }>({ projectId: null, patch: {} });
  const answersTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushAnswers = React.useCallback(async () => {
    if (answersTimer.current) clearTimeout(answersTimer.current);
    answersTimer.current = null;
    const { projectId: target, patch } = pendingAnswers.current;
    pendingAnswers.current = { projectId: target, patch: {} };
    if (!target || Object.keys(patch).length === 0) return;
    setSavingAnswers(true);
    try {
      await saveAnswers(target, patch);
      setAnswersError(null);
      setSavedAt(Date.now());
    } catch (err) {
      // Keep it queued (newer keystrokes win) so the next change retries it.
      pendingAnswers.current = { projectId: target, patch: { ...patch, ...pendingAnswers.current.patch } };
      setAnswersError(errorText(err, "Your last answer didn't save. Keep typing to try again."));
    } finally {
      setSavingAnswers(false);
    }
  }, []);
  const setAnswer = (id: AnswerKey, value: string) => {
    if (!projectId || readOnly) return;
    setAnswers((a) => ({ ...a, [id]: value }));
    pendingAnswers.current = { projectId, patch: { ...pendingAnswers.current.patch, [id]: value } };
    if (answersTimer.current) clearTimeout(answersTimer.current);
    answersTimer.current = setTimeout(flushAnswers, SAVE_DEBOUNCE_MS);
  };
  // Save anything pending when switching project or leaving the page.
  React.useEffect(() => () => void flushAnswers(), [projectId, flushAnswers]);

  const onNarrativeSaved = React.useCallback(
    (n: StoredNarrative) => {
      setNarrative(n);
      setSavedAt(Date.now());
      // The focal question is projects.focal_question — refresh so the rest of the app shows it.
      store.refreshProjects().catch(() => {});
    },
    [store]
  );

  if (!projectId) return <p className="text-sm text-muted-foreground">Select a project to see its settings.</p>;
  if (loadError) return <p className="text-sm text-[#B91C1C]">{loadError}</p>;
  if (!state) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const ctx = fillContext(horizon);
  const noIndustry = !isIndustry(industry);
  const answered = countAnswered(answers);
  const time = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-[12.5px] text-muted-foreground">
          {readOnly ? "Your project setup and onboarding answers. You have view-only access." : "Your project setup and onboarding answers. Changes save automatically."}
        </span>
        {savingAnswers ? (
          <span role="status" className="text-xs text-[#92400E]">
            Saving…
          </span>
        ) : (
          savedAt && (
            <span role="status" className="text-xs text-[#047857]">
              ✓ Saved · {time}
            </span>
          )
        )}
      </div>

      <label className="block">
        <span className={FIELD_LABEL}>Project name</span>
        <input className={INPUT_CLASS} value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} placeholder="e.g. APAC Expansion 2030" />
        {name.trim().length < 2 && (
          <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
            Give the project a name.
          </span>
        )}
        {nameTaken && (
          <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
            {DUPLICATE_PROJECT_NAME_MESSAGE}
          </span>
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
          <input className={INPUT_CLASS} value={company} disabled={readOnly} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Helios Grid" />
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

      <section aria-label="Your answers" className="flex flex-col gap-2 border-t border-[#F3F4F6] pt-[18px]">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">Your answers</div>
            <div className="mt-0.5 text-xs text-muted-foreground">What you told us during onboarding. Your story and scenarios are drawn from these.</div>
          </div>
          <span className="font-mono text-[10.5px] tracking-[0.06em] text-muted-foreground">
            {answered} OF {TOTAL_QUESTIONS} ANSWERED
          </span>
        </div>
        {answersError && (
          <span role="alert" className="text-xs text-[#B91C1C]">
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
                className={cn("flex w-full items-center gap-2.5 border-0 px-3.5 py-[11px] text-left", isOpen ? "bg-[#FAFAFA]" : "bg-white")}
              >
                <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md bg-brand-orangeLight text-[11.5px] font-bold text-brand-orange700">
                  {i + 1}
                </span>
                <span className="flex-1 text-[13.5px] font-semibold text-brand-dark">{fill(set.title, ctx)}</span>
                <span className={cn("text-[11.5px]", missing ? "text-[#B45309]" : "text-muted-foreground")}>
                  {count ? `${count}/${set.questions.length}` : "Not answered"}
                </span>
                <span aria-hidden="true" className={cn("text-[11px] text-muted-foreground transition-transform", isOpen && "rotate-90")}>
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
                          <span className={cn("whitespace-pre-wrap text-[13.5px] leading-[1.55]", a ? "text-brand-dark" : "italic text-muted-foreground")}>{a || "No answer"}</span>
                        ) : (
                          <textarea
                            className={cn(INPUT_CLASS, q.big ? "min-h-[72px]" : "min-h-[48px]")}
                            rows={q.big ? 3 : 2}
                            value={answers[q.id] ?? ""}
                            placeholder={q.ph}
                            onChange={(e) => setAnswer(q.id as AnswerKey, e.target.value)}
                          />
                        )}
                      </label>
                    );
                  })}
                  {!readOnly && i === 0 && (
                    <span className="text-[11.5px] text-muted-foreground">
                      Saving answers doesn&apos;t rewrite your story. Use &quot;Regenerate narrative&quot; below to update it.
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section aria-label="Your story" className="flex flex-col gap-2.5 border-t border-[#F3F4F6] pt-[18px]">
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
            <span className="text-[13px] text-[#4B5563]">No story yet. The AI can write one from your answers{noIndustry ? " once you've chosen an industry" : ""}.</span>
            {!readOnly && (
              <Button variant="primary" size="sm" disabled={noIndustry || !(answers.decision ?? "").trim()} onClick={() => setWriteNow(true)}>
                <Icons.Sparkle size={12} stroke="#fff" /> Write my story with AI
              </Button>
            )}
          </div>
        )}
      </section>

      <section aria-label="Industry research" className="border-t border-[#F3F4F6] pt-[18px]">
        <ResearchPanel projectId={projectId} industry={isIndustry(industry) ? industry : null} research={research} onResearch={setResearch} inline readOnly={readOnly} />
      </section>
    </div>
  );
}
