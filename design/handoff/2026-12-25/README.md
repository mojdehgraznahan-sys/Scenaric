# Scenaric v3 handoff: new onboarding and Settings › Project

| File | What it is |
|---|---|
| `Scenaric v3 Standalone.html` | The clickable prototype in one file. Double-click to open (needs internet for React/Babel from unpkg). |
| `prototype/` | The prototype source, as in the design project. The files to port are `components/v3-onboarding.jsx` and `components/v3-settings-project.jsx`. The rest is existing v2 code, including the unchanged navigation. |
| `CLAUDE_CODE_SCENARIC_V3_PROMPTS.md` | 8 prompts to paste into Claude Code, one per message, in order. |
| `SCHWARTZ_METHODOLOGY_SKILL.md` | The project's methodology guardrails, for the repo root. |

## What changes

- **Onboarding:** project name, then time horizon, then company, then industry, which is required and has no default.
- **Questions:** four short question sets told as one story: what keeps you awake at night · looking out to the end of your horizon · what's already in motion · two endings.
- **Narrative:** the AI turns the answers into an editable narrative of your uncertainties and focal question. It autosaves, can be regenerated with an optional instruction, and an industry research panel runs on request.
- **Settings › Project:** the same basics in the same order (industry is never pre-filled; there is no "+ Add Signal" button here), your answers (editable), your story (editable, autosaved, regenerate) and industry research.

The left navigation and the scenario pages (Futures, Storyline and the rest) are **not** changed.

## Trying it

Open the standalone:

- **Onboarding:** click **Get started**. "Use the example project" and "Fill with example answers" fill everything quickly.
- **Settings › Project:** use **Settings** in the sidebar.
- **Starting over:** Settings › Project › **Reset**.

## What's simulated

- **AI:** opened as a file, the narrative and the research can't reach the AI. They show a draft built from your answers, and sample findings, each with a note saying so.
- **Saving:** everything is kept in the browser (`localStorage` key `fm.v3`). The prompts replace it with tables and server functions.

The standalone build changes top-level `const`/`let` in the inlined scripts to `var`, so files that share names can live in one page. The source in `prototype/` is unchanged.
