"use client";

// Autosave for a project's setup, shared by onboarding (src/app/onboarding/page.tsx) and
// Settings › Project (settings-project-tab.tsx), so both save the same way:
//  * useBasicsAutosave — name, horizon, company, industry; 500 ms after the last change.
//  * useAnswersAutosave — the question-set answers; 500 ms after typing stops, changed keys only.
import * as React from "react";
import { saveAnswers, updateProjectBasics } from "@/lib/actions/onboarding-v3";
import { isIndustry, type AnswerKey, type Answers, type Horizon } from "@/lib/onboarding/config";

export const SAVE_DEBOUNCE_MS = 500;

export interface Basics {
  name: string;
  horizon: Horizon;
  company: string;
  industry: string | null;
}

/**
 * Saves the basics 500 ms after they change. The values present when `ready` first becomes true
 * (just loaded, or just created) are taken as already saved. Nothing is sent while `canSave` is
 * false (e.g. a too-short or taken name). The industry is sent only once one is chosen: it can be
 * chosen or changed, never cleared.
 */
export function useBasicsAutosave({
  projectId,
  ready,
  basics,
  canSave,
  onSaved,
  onError,
}: {
  projectId: string | null;
  ready: boolean;
  basics: Basics;
  canSave: boolean;
  onSaved?: () => void;
  onError: (err: unknown) => void;
}) {
  const lastSaved = React.useRef<string>("");
  React.useEffect(() => {
    lastSaved.current = "";
  }, [projectId]);

  // Latest callbacks without making every render re-arm the timer.
  const handlers = React.useRef({ onSaved, onError });
  handlers.current = { onSaved, onError };

  const { name, horizon, company, industry } = basics;
  React.useEffect(() => {
    if (!projectId || !ready) return;
    const snapshot = JSON.stringify({ name, horizon, company, industry });
    if (!lastSaved.current) {
      lastSaved.current = snapshot; // the values just loaded or created — nothing to save
      return;
    }
    if (snapshot === lastSaved.current || !canSave) return;
    const t = setTimeout(async () => {
      try {
        await updateProjectBasics(projectId, { name, horizon, company, ...(isIndustry(industry) ? { industry } : {}) });
        lastSaved.current = snapshot;
        handlers.current.onSaved?.();
      } catch (err) {
        handlers.current.onError(err);
      }
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [projectId, ready, name, horizon, company, industry, canSave]);
}

/**
 * Queues answer edits and saves them 500 ms after typing stops, sending only the keys that changed.
 * Each queued edit remembers its project, so switching project can't save it to the wrong one. On
 * failure the edits stay queued (newer keystrokes win) and the next change retries them; nothing
 * typed is thrown away. Anything pending is saved when the project changes or the page closes.
 */
export function useAnswersAutosave({
  projectId,
  onSaved,
  onError,
}: {
  projectId: string | null;
  onSaved?: () => void;
  onError: (err: unknown) => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const pending = React.useRef<{ projectId: string | null; patch: Answers }>({ projectId: null, patch: {} });
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlers = React.useRef({ onSaved, onError });
  handlers.current = { onSaved, onError };

  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const { projectId: target, patch } = pending.current;
    pending.current = { projectId: target, patch: {} };
    if (!target || Object.keys(patch).length === 0) return;
    setSaving(true);
    try {
      await saveAnswers(target, patch);
      handlers.current.onSaved?.();
    } catch (err) {
      pending.current = { projectId: target, patch: { ...patch, ...pending.current.patch } };
      handlers.current.onError(err);
    } finally {
      setSaving(false);
    }
  }, []);

  const queue = React.useCallback(
    (id: AnswerKey, value: string) => {
      if (!projectId) return;
      // A different project's leftovers are saved first, to their own project.
      if (pending.current.projectId && pending.current.projectId !== projectId) void flush();
      pending.current = { projectId, patch: { ...pending.current.patch, [id]: value } };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
    },
    [projectId, flush]
  );

  React.useEffect(() => () => void flush(), [projectId, flush]);

  return { queue, flush, saving };
}
