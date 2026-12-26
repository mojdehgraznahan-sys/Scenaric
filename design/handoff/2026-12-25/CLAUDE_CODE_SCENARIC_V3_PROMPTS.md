# Claude Code: Scenaric v3, new onboarding and Settings › Project

Paste one prompt per message, in order. Wait for each to finish and review what it reports before sending the next.

## Scope

**In scope:** onboarding, and Settings › Project, which shows and edits everything onboarding collects.

**Out of scope:** the left navigation, and the Futures, Storyline, Matrix, Monitoring and Strategy pages. Leave them as they are.

What changes:

1. **Project basics:** project name first, then the time horizon right after it, then company (optional) and industry.
2. **Industry is required and has no default.** The user must choose one, in onboarding and in Settings.
3. **New questions,** asked as one guided story in four parts:
   - What keeps you awake at night
   - Looking out to {last year of the horizon}
   - What's already in motion
   - Two endings
4. **The AI turns the answers into a narrative** of the user's uncertainties and focal question. The user edits it, and every change autosaves.
5. **The user can regenerate the narrative with AI** (with an optional instruction), and can **ask the AI to research the industry**.
6. **Settings › Project holds all of it:** the basics in the same order, the answers (editable), the narrative (editable, autosaved, regenerate) and industry research.

Copy rule: nothing on screen mentions Schwartz, a book, chapters or an "oracle". The method stays behind the scenes (see `SCHWARTZ_METHODOLOGY_SKILL.md`).

## Before you start

1. Copy `prototype/` into the repo at `design/scenaric-v3/` and `Scenaric v3 Standalone.html` next to it. Commit both.
   - Open the standalone to click through it. It needs internet for React/Babel. Go to **Get started** for onboarding, and to **Settings** in the sidebar for the new Project tab.
   - The files to port are `components/v3-onboarding.jsx` (onboarding, narrative editor, research panel) and `components/v3-settings-project.jsx` (Settings › Project). `components/v3-app-shell.jsx` only shows that the navigation is unchanged. Everything else is existing v2 code.
2. Put `SCHWARTZ_METHODOLOGY_SKILL.md` at the repo root.
3. **Port, don't redesign.** Keep the order, copy and behaviour. In the prototype, state lives in `localStorage` key `fm.v3` (`useV3()`), and AI calls go through `window.claude.complete` with a fallback. Those are what you replace.

---

## Prompt 1 — Orient (read-only)

```
Read design/scenaric-v3/components/v3-onboarding.jsx and v3-settings-project.jsx end to end, and open Scenaric v3 Standalone.html. Then read SCHWARTZ_METHODOLOGY_SKILL.md. Make no changes. Report:
1. Where our onboarding flow and the Settings page (Project tab) live: routes, components, server functions.
2. How the projects table stores name, horizon, industry, company and focal question. Is industry free text, an enum or nullable, and does it have a default?
3. Where onboarding answers are stored today (table or column), and which keys they use.
4. What the current Settings › Project shows: fields, an onboarding-answers section, a project assistant. Quote their components.
5. Every AI call made during onboarding or in Settings: function, prompt location, web access yes/no.
6. The RLS predicate for project-scoped tables (quote it).
Confirm that you will not touch the left navigation or the scenario pages.
```

---

## Prompt 2 — Schema

```
Write ONE new migration. Don't edit existing migrations. Where Prompt 1 found an existing place for the same data, extend it instead and tell me.

projects:
- horizon text not null check in ('1-2 years','3-5 years','5-10 years','10+ years') default '5-10 years'
- company text null
- industry text null check (industry is null or industry in ('Energy & Utilities','Technology','Financial Services','Healthcare & Life Sciences','Consumer Goods & Retail','Manufacturing & Industrials','Transport & Logistics','Public Sector','Other')). No default.
  It stays nullable in the database so existing projects can load; the app requires it (Prompts 4 and 5). Map existing values to the nearest option, and leave it null where nothing fits.
- focal_question text null (keep it if it exists)

onboarding answers (reuse the existing table/column from Prompt 1 if there is one):
- answers jsonb with keys awake, decision, owner, uncert, o1, know, given, actors, good, bad
- completed_at, updated_at, updated_by

project_narratives (new, one row per project):
- project_id pk references projects on delete cascade
- situation, worry, uncertainties, motion, hope, focal: text not null
- edited boolean not null default false (true once the user changes AI text)
- source text check in ('ai','template') (template = written from the answers without the model)
- updated_at, updated_by
project_narrative_versions: id, project_id, sections jsonb, reason check in ('generated','regenerated','autosave','undo'), created_at. Keep the last 20 per project.

research_runs: id, project_id, industry, status check in ('running','done','failed'), started_at, finished_at.
research_findings: id, run_id, project_id, category, text, source_url, source_title, published_at.

RLS on every new table: mirror the project predicate from Prompt 1 exactly; members read, editors and owners write. Never `using (true)`.
Paste relrowsecurity and the policy list when done.
```

---

## Prompt 3 — Shared definitions

```
Create one shared module (e.g. lib/onboarding/config.ts) from the constants in v3-onboarding.jsx, so onboarding and Settings use the same definitions:
- HORIZONS: [value, label, subtitle] as in V3_HORIZONS ("5–10 years" marked "The long view · recommended").
- INDUSTRIES: the nine options in V3_INDUSTRIES.
- QUESTION_SETS: the four sets in V3_CHAPTERS, with id, title, intro, feeds and questions ({id, q, ph, big, opt}). Copy the text exactly. {h} is the horizon label and {end} the horizon's last year; export a fill(text, {h, end}) helper and a horizonYears(horizon) helper (see v3Years).
- focalFramings(answers, horizon): the three framings from v3Focals.
Name things "question sets" or "steps" in code. Don't use "chapter".
```

---

## Prompt 4 — Onboarding

```
Rebuild onboarding to match v3-onboarding.jsx. Keep the layout, order and copy exactly.

Step 1, "Let's set up your project" (one screen):
- Project name (required) → time horizon (four cards, "5–10 years" preselected, with the "Your scenarios will run to …" line) → Company (optional) → Industry.
- Industry is a select that starts on the disabled placeholder "Choose your industry". Nothing is preselected.
- "Start the story" doesn't advance until name and industry are set. Instead it shows "Give the project a name." / "Choose an industry to continue." and marks the field aria-invalid.

Steps 2–5, the four question sets:
- Each shows "{n} OF 4 · {title}", the intro, a "Feeds: …" line, its questions and "← Back" / "Continue". The last set's button says "Write my narrative".
- Required questions need 4+ characters; optional ones are marked "· optional".
- "Your story so far" (collapsible) recaps the earlier answers.
- Save answers as the user types (debounced 500 ms), so a refresh resumes where they left off.

Step 6, "Your story": the narrative editor (V3Narrative, V3AutoText):
- Six sections (where you stand; what keeps you up at night; what you can't yet know, one per line; what's already in motion; the ending you're aiming for; your focal question). The focal question is highlighted, with "Other framings" from focalFramings().
- Autosave 700 ms after the last keystroke, with "Saving…" / "✓ Saved · {time}".
- "Regenerate with AI": an optional instruction input. If the narrative was edited, show the inline confirm "This replaces your edits. You can undo it afterwards." "Undo regenerate" restores the previous version.
- "← Change my answers" returns to the last question set.
- "Build my four futures" (focal question 15+ characters) saves projects.focal_question, marks onboarding complete, and starts our EXISTING futures generation.

Industry research panel (V3Research) beside every step:
- Before an industry is chosen, it explains what it will do. After, "Research {industry} with AI" runs Prompt 6's research-industry, lists the findings by category, and offers "Research again".

The demo buttons "Use the example project" and "Fill with example answers" appear only behind a DEMO flag.
```

---

## Prompt 5 — Settings › Project

```
Replace the Project tab of Settings with V3ProjectSettings from v3-settings-project.jsx. Keep the other tabs (Team, AI Analyst, Integrations, Billing) as they are. Top to bottom:

1. "Your project setup and onboarding answers. Changes save automatically." and a "✓ Saved · {time}" status.
2. Project name. Autosave (debounced 500 ms).
3. Time horizon: the same four cards as onboarding, right under the name, with "Your scenarios run to …. Changing this updates the questions below; your existing scenarios aren't rebuilt until you ask." Changing it rewrites {h}/{end} in the question text. It does NOT regenerate scenarios.
4. Company (optional) and Industry (required, placeholder "Choose your industry", no default). When industry is empty, show the red field and "Choose an industry. It's required, and research and scenarios depend on it." Projects migrated without an industry land in this state. Never fill industry in from another source (a seed value, the company, an old default like "Technology"): only the user's own choice sets it.
5. "Your answers": "N OF 10 ANSWERED" (count from QUESTION_SETS) and four collapsible cards, numbered 1–4, titled like onboarding ("Looking out to 2036", …).
   - Each card's count shows amber when a required answer is missing. The first card starts open.
   - "Edit answers" turns that set into textareas with Save answers / Cancel, plus the note "Saving answers doesn't rewrite your story. Use "Regenerate narrative" below to update it."
   - Save only that set's keys, optimistically, rolling back with an error toast if it fails.
6. "Your story": the same narrative editor as onboarding (no intro bubble, no "Build my four futures"), with autosave, regenerate and undo.
   - With no narrative yet, show "No story yet…" and "Write my story with AI", disabled until there's an industry and a decision answer.
   - When the focal question changes, update projects.focal_question so the rest of the app shows it.
7. The industry research panel, inline.
8. The page header on Settings has no "+ Add Signal" button (the top bar hides it on Settings, as it already does on Home, Matrix, etc.).

Remove the old Project-tab items this replaces: the plain Focal question / Time horizon / Industry fields, the old "Onboarding answers" (blocks A–D), and the old project assistant chat. Viewers (read-only role) see everything but can't edit.
```

---

## Prompt 6 — AI: narrative and industry research

```
Create two server functions or Edge Functions. Each validates the model's JSON, retries once on a failure, then falls back as below.

generate-narrative { project_id, instruction? }
- Reads the answers, the project (company, industry, horizon) and the latest research findings.
- Uses the prompt in v3AiNarrative (v3-onboarding.jsx): plain English, second person, no hype. The JSON shape is {situation, worry, uncertainties ("\n"-separated, 3–5 lines), motion, hope, focal}, and focal starts with How or What and names the horizon.
- Validate that every key is a non-empty string and that focal is 15–220 characters.
- Write project_narratives (source 'ai', edited false) and a version row.
- If the model fails twice, write v3TemplateNarrative's output with source 'template'. The UI then shows its note that the AI couldn't be reached.
- No web access in this function.

research-industry { project_id }
- The only onboarding/settings step allowed to search the web.
- Return 5–6 recent, concrete developments (competitors, regulation, market, technology, macro) as {category, text, source_url, source_title, published_at}. Drop any finding without a source URL.
- Save research_runs and research_findings, and add each finding to the Knowledge Base as an unconfirmed, externally sourced signal.
- Limit: 3 runs per project per hour.
```

---

## Prompt 7 — Existing projects

```
A one-off script (dry-run by default, with --apply):
- Map old onboarding answers to the new keys: awake, decision, owner, o1 and given carry over as they are. o2, o3 and the old "open" answer join into uncert, separated by "; ". actors, good and bad carry over. stakes and turns have no new home: keep them in the stored JSON, but don't show them.
- Leave industry null where it doesn't match an option; Settings will ask for it.
- Also set industry to null for projects whose industry was never chosen by the user (e.g. a value filled in by a default such as "Technology"). If you can't tell, add `industry_confirmed boolean default false`, set it to true only when the user picks an industry, and treat an unconfirmed industry as empty in the UI.
- Don't create narratives for existing projects. Settings offers "Write my story with AI".
- Report: projects migrated, projects without an industry, answers that couldn't be mapped.
```

---

## Prompt 8 — QA checklist

```
Report pass or fail for each, with evidence:
1. The left navigation is unchanged (diff the nav config before and after).
2. Onboarding order is project name → time horizon → company → industry. Industry starts empty, and Continue shows both error messages when they're missing.
3. The question text uses the chosen horizon ("Looking out to 2036", "Over the next 5–10 years…"). Refreshing mid-way keeps the answers.
4. No screen contains "Schwartz", "book", "chapter" or "oracle" (grep the UI strings).
5. The narrative is generated, every section is editable, edits autosave within ~1 s, regenerate asks before overwriting edits, and undo restores them.
6. Research returns sourced findings, they appear in the Knowledge Base as unconfirmed external signals, and a 4th run within an hour is refused.
7. Settings › Project shows the same order: name, horizon, company, industry (required), answers, story, research. Editing any of them saves and survives a reload.
8. A migrated project without an industry shows the required-industry error in Settings, and "Write my story with AI" is disabled until it's chosen.
9. Settings › Project never shows "Technology" (or any industry) pre-selected for a project where the user hasn't chosen one, and the Settings header has no "+ Add Signal" button.
9. Changing the horizon in Settings updates the question titles and doesn't rebuild scenarios.
10. Editing the focal question in Settings updates projects.focal_question.
11. RLS: a user from another project gets zero rows from every new table; a viewer can't save.
```
