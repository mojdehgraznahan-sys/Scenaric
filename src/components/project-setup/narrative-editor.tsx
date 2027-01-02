"use client";

// "Your story" — the narrative editor (prototype V3Narrative), shared by onboarding's last step
// and Settings › Project. Six editable sections; every edit autosaves 700 ms after typing stops;
// "Regenerate with AI" takes an optional instruction, asks before replacing the user's edits,
// and "Undo regenerate" brings the previous version back. The focal question is highlighted,
// with the other two framings (focalFramings) one click away.
//
// Writing it yourself (beta feedback 2027-01-01): every section is a visible box with a guiding
// placeholder; "I'd rather write it myself" skips the AI draft in onboarding; "Start over in my own
// words" clears everything but the focal question (startStoryInOwnWords), and Undo brings the
// previous version back.
import * as React from "react";
import { Icons } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { AutoText, Bubble, INPUT_CLASS } from "./basics";
import { focalFramings, MIN_FOCAL_LENGTH, NARRATIVE_LABELS, type Answers, type Narrative, type NarrativeKey } from "@/lib/onboarding/config";
import type { StoredNarrative } from "@/lib/onboarding/narrative-store";
import { saveNarrative, startStoryInOwnWords, undoRegenerate } from "@/lib/actions/narrative";
import { generateNarrative } from "@/lib/actions/ai-narrative";

const AUTOSAVE_MS = 700;

// What to write in each section, shown while it's empty — the guide for writing it yourself.
const PLACEHOLDERS: Record<NarrativeKey, string> = {
  situation: "Where does the business stand today? Your position, your customers, what's working.",
  worry: "What keeps you up at night about the next few years?",
  uncertainties: "What can't you know yet? One per line, e.g. how fast customers move to ordering online",
  motion: "What's already changing, whatever you decide?",
  hope: "If things go well, where do you want to be by the end of your horizon?",
  focal: "The one question about the future your strategy has to answer, e.g. How should we grow over the next five years?",
};

function timeOf(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
}

function errorText(err: unknown, fallback: string): string {
  const m = err instanceof Error ? err.message : "";
  return m && m.length < 200 && !/internal|fetch/i.test(m) ? m : fallback;
}

export function NarrativeEditor({
  projectId,
  horizon,
  answers,
  initial,
  autoGenerate,
  hasResearch,
  onSaved,
  build,
  readOnly,
}: {
  projectId: string;
  horizon: string;
  answers: Answers;
  initial: StoredNarrative | null;
  /** Onboarding: write the first draft as soon as the editor opens, if there isn't one. */
  autoGenerate?: boolean;
  hasResearch?: boolean;
  onSaved?: (n: StoredNarrative) => void;
  /** Onboarding only: the closing "Happy with the story?" card, with an optional second way on. */
  build?: {
    label: string;
    body: string;
    busy: boolean;
    busyLabel?: string;
    onBuild: (n: Narrative) => void;
    secondary?: { label: string; hint: string; onClick: (n: Narrative) => void };
  };
  readOnly?: boolean;
}) {
  const [stored, setStored] = React.useState<StoredNarrative | null>(initial);
  const [draft, setDraft] = React.useState<Narrative | null>(initial?.sections ?? null);
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [ask, setAsk] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  const [canUndo, setCanUndo] = React.useState(false);
  // What Undo reverses: an AI rewrite, or starting over in your own words.
  const [undoKind, setUndoKind] = React.useState<"regenerate" | "startOver">("regenerate");
  const [confirmStartOver, setConfirmStartOver] = React.useState(false);
  const dirty = React.useRef(false);
  // Set once the user chooses to write it themselves: an AI draft still on its way is ignored.
  const writingOwn = React.useRef(false);

  const generate = React.useCallback(
    async (instruction?: string) => {
      setBusy(true);
      setNote("");
      setError(null);
      setConfirm(false);
      try {
        const hadOne = !!stored;
        writingOwn.current = false;
        const { narrative, fromTemplate } = await generateNarrative(projectId, instruction || null);
        if (writingOwn.current) return; // they chose to write it themselves meanwhile
        dirty.current = false;
        setStored(narrative);
        setDraft(narrative.sections);
        setCanUndo(hadOne);
        setUndoKind("regenerate");
        onSaved?.(narrative);
        setNote(
          fromTemplate
            ? instruction
              ? "The AI couldn't be reached, so this is a fresh draft from your answers; your instruction wasn't applied."
              : "The AI couldn't be reached, so this draft was written from your answers."
            : ""
        );
        setAsk("");
      } catch (err) {
        if (!writingOwn.current) setError(errorText(err, "Couldn't write the story. Try again."));
      } finally {
        // If they switched to writing it themselves, that step ends the busy state.
        if (!writingOwn.current) setBusy(false);
      }
    },
    [projectId, stored, onSaved]
  );

  const started = React.useRef(false);
  React.useEffect(() => {
    if (autoGenerate && !initial && !started.current && !readOnly) {
      started.current = true;
      generate();
    }
  }, [autoGenerate, initial, readOnly, generate]);

  // Autosave: only user edits (dirty) are saved — never the text the AI just wrote.
  React.useEffect(() => {
    if (!draft || !dirty.current || readOnly) return;
    setSaving(true);
    const t = setTimeout(async () => {
      try {
        const saved = await saveNarrative(projectId, draft);
        setStored(saved);
        onSaved?.(saved);
        setError(null);
      } catch (err) {
        setError(errorText(err, "Couldn't save your last change. Keep typing to try again."));
      } finally {
        setSaving(false);
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [draft, projectId, readOnly, onSaved]);

  const edit = (k: NarrativeKey) => (v: string) => {
    dirty.current = true;
    setDraft((d) => (d ? { ...d, [k]: v } : d));
  };

  // Clear the sections (the focal question stays) to write them in your own words.
  const writeItMyself = async () => {
    writingOwn.current = true;
    setBusy(true);
    setError(null);
    setNote("");
    setConfirm(false);
    setConfirmStartOver(false);
    try {
      const hadText = !!stored && Object.entries(stored.sections).some(([k, v]) => k !== "focal" && v.trim());
      const blank = await startStoryInOwnWords(projectId);
      dirty.current = false;
      setStored(blank);
      setDraft(blank.sections);
      setCanUndo(hadText);
      setUndoKind("startOver");
      onSaved?.(blank);
    } catch (err) {
      setError(errorText(err, "Couldn't clear the story. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      const restored = await undoRegenerate(projectId);
      dirty.current = false;
      setStored(restored);
      setDraft(restored.sections);
      setCanUndo(false);
      onSaved?.(restored);
    } catch (err) {
      setError(errorText(err, "Couldn't undo. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (busy && !draft) {
    return (
      <Bubble from="ai">
        <span className="flex flex-col items-start gap-2">
          <span role="status" className="animate-pulse font-mono text-body text-brand-orange700">
            Writing your narrative from your answers{hasResearch ? " and the industry research" : ""}…
          </span>
          {!readOnly && (
            <button type="button" onClick={() => void writeItMyself()} className="border-0 bg-transparent p-0 text-ui font-medium text-brand-orange700 underline-offset-2 hover:underline">
              I&apos;d rather write it myself
            </button>
          )}
        </span>
      </Bubble>
    );
  }
  if (!draft) {
    return error ? (
      <div className="flex flex-col gap-2">
        <span role="alert" className="text-body text-danger">
          {error}
        </span>
        {!readOnly && (
          <Button variant="ghost" size="sm" className="self-start" onClick={() => generate()}>
            Try again
          </Button>
        )}
      </div>
    ) : null;
  }

  const edited = dirty.current || !!stored?.edited;
  const framings = focalFramings(answers, horizon)
    .filter((f) => f !== draft.focal)
    .slice(0, 2);

  return (
    <div className="flex flex-col gap-3.5">
      {build && (
        <Bubble from="ai">
          Here&apos;s the story your answers tell: the uncertainties you face and the question your planning should answer. It&apos;s yours to
          edit; changes save as you type.
        </Bubble>
      )}

      <div className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-white px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="flex flex-col gap-0.5">
            <span className="text-title-sm font-semibold">Your situation, in a story</span>
            {!readOnly && <span className="text-xs text-muted-foreground">Edit any part, or rewrite it completely in your own words. It saves as you type.</span>}
          </span>
          {!readOnly && (
            <span role="status" className={saving ? "text-xs text-warning" : "text-xs text-success-strong"}>
              {saving ? "Saving…" : `✓ Saved${stored ? " · " + timeOf(stored.updatedAt) : ""}`}
            </span>
          )}
        </div>
        <AutoText label={NARRATIVE_LABELS.situation} value={draft.situation} onChange={edit("situation")} readOnly={readOnly} placeholder={PLACEHOLDERS.situation} />
        <AutoText label={NARRATIVE_LABELS.worry} value={draft.worry} onChange={edit("worry")} readOnly={readOnly} placeholder={PLACEHOLDERS.worry} />
        <AutoText label={NARRATIVE_LABELS.uncertainties} value={draft.uncertainties} onChange={edit("uncertainties")} rows={4} readOnly={readOnly} placeholder={PLACEHOLDERS.uncertainties} />
        <AutoText label={NARRATIVE_LABELS.motion} value={draft.motion} onChange={edit("motion")} readOnly={readOnly} placeholder={PLACEHOLDERS.motion} />
        <AutoText label={NARRATIVE_LABELS.hope} value={draft.hope} onChange={edit("hope")} readOnly={readOnly} placeholder={PLACEHOLDERS.hope} />
        <AutoText
          big
          label={NARRATIVE_LABELS.focal}
          value={draft.focal}
          onChange={edit("focal")}
          readOnly={readOnly}
          placeholder={PLACEHOLDERS.focal}
          hint={
            !readOnly && framings.length > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5 text-meta text-muted-foreground">
                Other framings:
                {framings.map((f) => (
                  <Button key={f} type="button" variant="ghost" size="sm" className="h-auto whitespace-normal text-left text-meta leading-[1.35]" onClick={() => edit("focal")(f)}>
                    {f}
                  </Button>
                ))}
              </span>
            ) : undefined
          }
        />
        {error && (
          <span role="alert" className="text-xs text-danger">
            {error}
          </span>
        )}
      </div>

      {!readOnly && (
        <div className="flex flex-col gap-2 rounded-[14px] border border-border bg-subtle p-3.5">
          <span className="text-body font-semibold">Rewrite it</span>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Optional: tell the AI what to change
            <input
              className={INPUT_CLASS}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              placeholder="e.g. focus more on supply-chain risk; make the focal question shorter"
            />
          </label>
          <span className="flex flex-wrap items-center gap-2">
            {!confirm ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => (edited ? setConfirm(true) : generate(ask.trim()))}>
                <Icons.Sparkle size={12} /> {busy ? "Writing…" : "Regenerate narrative"}
              </Button>
            ) : (
              <>
                <span className="text-ui text-warning">This replaces your edits. You can undo it afterwards.</span>
                <Button variant="primary" size="sm" disabled={busy} onClick={() => generate(ask.trim())}>
                  Regenerate
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>
                  Cancel
                </Button>
              </>
            )}
            {canUndo && !confirm && !confirmStartOver && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={undo}>
                {undoKind === "startOver" ? "Bring back the previous version" : "Undo regenerate"}
              </Button>
            )}
            {hasResearch && <span className="text-meta text-muted-foreground">Uses your answers and the industry research.</span>}
          </span>
          {note && (
            <span role="status" className="text-xs leading-[1.45] text-info">
              {note}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
            {!confirmStartOver ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || confirm}
                onClick={() => (Object.entries(draft).some(([k, v]) => k !== "focal" && v.trim()) ? setConfirmStartOver(true) : void writeItMyself())}
              >
                Start over in my own words
              </Button>
            ) : (
              <>
                <span className="text-ui text-warning">This clears everything except your focal question. You can undo it afterwards.</span>
                <Button variant="primary" size="sm" disabled={busy} onClick={() => void writeItMyself()}>
                  Clear and start over
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmStartOver(false)}>
                  Cancel
                </Button>
              </>
            )}
          </span>
        </div>
      )}

      {build && (
        <div className="flex flex-col gap-2.5 rounded-[14px] border border-border p-[18px]">
          <span className="text-title-sm font-semibold">Happy with the story?</span>
          <span className="text-body leading-[1.55] text-text-2">{build.body}</span>
          <Button
            variant="primary"
            className="rounded-xl py-3"
            disabled={build.busy || saving || draft.focal.trim().length < MIN_FOCAL_LENGTH}
            onClick={() => build.onBuild(draft)}
          >
            <Icons.Sparkle size={14} stroke="#fff" /> {build.busy ? build.busyLabel ?? "Working…" : build.label}
          </Button>
          {build.secondary && (
            <div className="flex flex-col gap-1.5 border-t border-hairline pt-3">
              <span className="text-ui leading-[1.5] text-text-2">{build.secondary.hint}</span>
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                disabled={build.busy || saving || draft.focal.trim().length < MIN_FOCAL_LENGTH}
                onClick={() => build.secondary!.onClick(draft)}
              >
                {build.secondary.label} <Icons.ArrowRight size={12} />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

