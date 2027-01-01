# Signals and events: a simpler flow for people new to the method

**Written:** 2027-01-01 · **Updated:** 2027-01-01 (events' two jobs; Phase 4 redirected to the walk back) · **Status:** Phases 1–6 shipped, Phase 7 built · **Trigger:** beta feedback

## Why

Beta users said two things:

1. The word **"force"** doesn't land. Use **"signal"** everywhere.
2. The difference between a **signal** and an **event** is hard to grasp.

A review of the whole journey, from onboarding to the Matrix, found a bigger problem behind the second point. The app's value is that the AI helps people see **events they wouldn't think of themselves**. The AI held back exactly there:

- **Onboarding research was ignored when signals were drafted.** *(Fixed in Phase 2.)*
- **Events came last, in small numbers, one click at a time.** *(Fixed in Phase 3.)*
- **The "what are we missing?" tools are hidden** in the AI Analyst panel.
- **Users must know the method before they start.** Signals has two buttons, "Add signal" and "+ Add event".
- **Users judged abstractions first.** *(Fixed in Phase 3: signals are questions, with events under each answer.)*
- **The walk back ignores the evidence.** Found after Phase 3:
  - Chain generation in Futures (`generateChain`, `ai-futures.ts`) gets only the future's end-state story and the strategic choices. It never sees the events already on Signals.
  - So the same development can exist twice, once as evidence on Signals and once as a chain step, with no link between them.
  - The "events you couldn't think of" work is split across two places that don't know about each other.

## The idea in one line

**Lead with events.** Users react to concrete things that could happen. The AI groups them under signals, each worded as a plain question with two possible answers. Later, the walk back from each future builds on those same events.

## Terms (one definition, used everywhere)

| Term | Definition shown to users | Example |
|---|---|---|
| **Signal** | A question about your future that could go two ways by {horizon}. | *Will customers pay more for speed, or less?* (Pay less ↔ Pay more) |
| **Event** | Something that happens, or could happen, and pushes a signal one way. | *A competitor launches a same-day service at no extra cost.* |

- Each definition appears with an example from the user's own industry (`src/lib/examples.ts`).
- The Glossary entry is **"Signal (also called a driving force)"**.
- The nav stays **"Signals"**. The Matrix places signals: only a signal has two ends, so only a signal can be an axis.

## Events have two jobs, in two places

Decided 2027-01-01, after asking "if the Matrix ranks signals, why make events on Signals at all?"

| | **On Signals (before the Matrix)** | **In Futures (after the four futures exist)** |
|---|---|---|
| **Job** | **Evidence.** What would push each signal one way or the other. | **The walk back.** The causal chain from today to one future. |
| **Why it's needed** | "Could go either way" is hard to judge in the abstract. Concrete events on both sides are how a new user judges uncertainty and impact on the Matrix. | The method's backcast: what would have to happen, in order, for this future to arrive. |
| **How many** | **Light:** 1–2 per end. Enough to make the question real; not a story. | **Full:** one chain per future, 4–8 steps depending on the horizon. |
| **How imaginative** | Mostly grounded (story, documents, research). At most 1 "💡 AI idea" per end. | **This is where the AI imagines most:** steps nobody wrote down, real precedents from other industries, wildcards. |
| **Also used by** | Matrix axis-end headlines and the four worlds' "front pages"; wildcards feed the four futures; Monitoring's "suggest events to monitor" and the weekly news scan. | Monitoring tracks each future's chain against that future. |

**The link between them:** a future's chain **reuses the Signals events for its own two axis ends** as steps where they fit, and adds new steps around them. The chain then grows out of the evidence. It doesn't run alongside it. Monitoring watches one set of events, not two copies.

Why events stay on Signals (the alternative was to make events only in chains):
- The Matrix headlines and four-world front pages would have no material.
- New users would be back to judging abstract variables, which undoes Phase 3.
- Monitoring would have nothing to watch until futures exist.

## What stays the same

- Nothing becomes a real signal or event until the user keeps it. The AI drafts; the user decides.
- Every AI suggestion says where it came from: **your story**, **your documents**, **research** (with a link) or **AI idea**.
- No database names, routes or code identifiers change for the rename.

---

## Phase 1: rename Force to Signal ✅ shipped (`57a5087`)

- "Signal" replaces "force" in every on-screen string, in server errors, and in the AI's own wording. The AI's wording is covered by one rule in the shared preamble (`SYSTEM_PREAMBLE`, `src/lib/ai/client.ts`).
- Glossary: "Signal (also called a driving force)".
- Nothing new to migrate. AI check reasons saved before the change keep the word "force" until they're re-run.

## Phase 2: research feeds the drafting ✅ shipped (`2663487`) · migration 0079

- Industry research starts by itself in onboarding once the project exists.
  - It runs through `POST /api/projects/:id/research`, not a server action. A page's server actions run one at a time, so a 1–2 minute search would have held up autosaves.
- `suggestForces` and event drafting read the latest research findings (`src/lib/research-context.ts`). Drafts based on them are labelled "From research"/"Research", with a source link.
- Drafting waits up to 20 seconds for research that's still running.
- Before 0079 runs, research-based signal suggestions are left out and everything else saves.

## Phase 3: lead with events (one review screen) ✅ shipped (`15c5bc5`) · migration 0080

- **The review screen.** "Here's what could shape your future" (`signals/suggested-review.tsx`):
  - each suggested signal appears as a question, with its events under each answer
  - events are drafted before review, three at a time, through `POST /api/projects/:id/force-proposals/:proposalId/draft-events`
  - Keep, Remove and Keep all (`keepSuggestedSignals`) create the signals and their remaining events in one step.
- **Questions everywhere.**
  - `signals.question` / `force_proposals.question`; signal cards show the question with the title underneath.
  - "✦ Word N as questions" fills in older signals.
  - Editing a signal's title or ends clears a question that no longer fits.
- **Drafted before keeping.** `event_proposals.force_proposal_id` and `force_proposals.events_drafted_at` let events be drafted before the signal is kept.
- **Events stay light.** Drafting still gives at most 1 grounded and 1 imagined event per end, which matches the "evidence" job above.

---

## Phase 4: the walk back builds on the evidence, and imagines the rest

**Status:** built 2027-01-01 · **Migration:** 0081 (`chain_events.basis`, for the labels) · **Risk:** medium (chain quality, and not rewording users' own events)

**What users see:** each future's chain, in Futures and on the Storyline:
- includes the events they already kept on Signals for that future's two ends, marked **"From your signals"**, as steps in their proper place
- adds new steps between and around them, including clearly marked **"💡 you might not have thought of this"** steps with a real precedent from another industry.

**Changes:**

- **Give the chain the evidence.** `generateChain` (`src/lib/actions/ai-futures.ts`) gets a new input, `evidence_events`: the project's events linked to this future's two axis signals **on the ends this future takes** (`event_signal_links.side`, matched to the future's quadrant).
  - Also passed: the Matrix headline event for each end (`axis_headlines`), and the project's wildcard events, as candidates.
  - Limit to about 12, headlines first, then events that have happened, then the highest impact.
- **Tell the AI to reuse before inventing.**
  - Prompt: use an evidence event as a step when it genuinely belongs in this future's path. Set `from_event_id` and keep its wording. Add new steps only where the path needs them.
  - Never reuse an event from the opposite end, because it pushes the other way.
- **New chain output fields:**
  - `from_event_id` (nullable), checked server-side against the ids given
  - `basis`: `"evidence"` | `"new"` | `"imagined"`. "Imagined" steps must carry an `analog`; the prompt already requires one for every step.
- **Link, don't copy.** When a step reuses an evidence event, set `chain_events.promoted_event_id` to the existing event id at save time.
  - The chain sync (`src/lib/chain-monitoring.ts`) then tracks it against the future through `event_scenario_links`, like any other chain step.
  - **The sync must never reword an event it didn't create.** Today it overwrites title, description, window and precursor to match the chain. Change that to update wording only when `events.created_via = 'chain'`.
  - Removing a reused step from a chain leaves the Signals event as it is, **and still tracked for that future**. The sync only untracks events the chain made, and a Signals event that pushes toward this future's ends is fair evidence for it anyway. Untrack it in Monitoring if needed.
- **More imagination here, not on Signals.** The chain prompt gets an explicit allowance:
  - up to 2 "imagined" steps per chain, each a development nobody on the team wrote down, with a real precedent (`analog`)
  - the project's wildcard events are offered as possible turning points.
- **Show it.** In the chain view (`scenarios/storyline/story-chain.tsx` and the Futures chain) each step gets a small label:
  - "From your signals": links to the event
  - "💡 AI idea": shows the precedent
  - new steps need no label.
  - A line under each chain: *"3 of 7 steps come from your signals. 2 are ideas you might not have considered."*
- **Chains made before this change** keep working as they are. "Regenerate chain" picks up the evidence.

**Checks:**
- A future whose axis ends have events shows them in its chain, linked and not duplicated.
- Editing a chain step that came from a Signals event doesn't reword the Signals event.
- Removing it from the chain leaves the Signals event in place.

---

## Phase 5: "What are you missing?" on Signals (gaps only)

**Status:** built 2027-01-01 · **Migration:** none · **Risk:** low

As built: a new step, `findWhatsMissing` (`ai-whats-missing.ts`, web search allowed), called through `POST /api/projects/:id/whats-missing`. It suggests up to 3 signals. Empty-area ones are saved as source `wider_view`; recent-news ones as `research`, with their link. `runFindScan` still feeds the separate "Suggestions" box, as before. Its `ai_runs` rows record that the check ran, so the automatic run happens once per project. A manual re-check is refused within 10 minutes of the last one.

Narrowed from the original Phase 4: imagining events now belongs to the walk back (Phase 4). On Signals, the AI's job is to spot **signals** the team hasn't considered.

**What users see:** a short **"What are you missing?"** section under the review or the signal cards, with up to 3 suggestions, each with a one-line reason:
- **Empty areas:** if a whole area (Social, Technology, Economic, Ecological, Political) has no signal, a suggested signal for it. For example: *"Nothing on regulation yet. Here's one to consider."*
- **Recent developments:** a web search for real recent news that points to a signal the team doesn't have, with source links.

**Changes:**
- Reuse `runFindScan` (web) plus the empty-area check. Results arrive as suggested signals in the Phase 3 review, with their events drafted like any other, so there's no second review pattern.
- It runs once after the first review is kept, then on request. It stays in the AI Analyst under its current name too.
- **Signals events stay light:** at most 1 grounded and 1 imagined event per end, as now. The original plan's "2 imagined per end" is dropped.

**Cost:** one web scan per project after the first review, then on request.

---

## Phase 6: one "+ Add" box, and the AI sorts it

**Status:** built 2027-01-01 · **Migration:** none · **Risk:** low to medium

As built:
- `sortEntry` (`ai-sort-entry.ts`) and the "+ Add" pop-up (`signals/add-entry-modal.tsx`) hand the entry to the existing add-event or add-signal pop-up, already filled in. The add-signal pop-up now takes a preset, including the question.
- The fixes are in `signal-fixes.ts`. **Change from the plan:** moving a signal under another asks which way it pushes and says what will happen, **instead of an Undo**. Deleting a signal cascades to its Matrix place, headlines, links and checks, so a faithful Undo would have to rebuild all of them.
- Events that were only under the moved signal go to the inbox to be re-tied, since their direction was relative to the old ends.

**What users see:** one **"+ Add"** button on Signals: *"What have you noticed, or what could happen?"* They never have to choose between "signal" and "event".

**Changes:**
- **A single add pop-up** replaces `add-force-modal.tsx` and `add-event-modal.tsx` as the entry point. Both stay as the two possible outcomes.
  1. **Free checks first**, with the rules in `src/lib/force-shape.ts`: a year or a direction word ("accelerates", "stalls") means it's most likely an event.
  2. **One AI call** that combines `suggestForceForEvent` with the signal-or-event check. It returns one of:
     - **Event:** "Pushes *Cost of borrowing* toward *expensive*". If nothing fits, it offers to draft a new signal from it.
     - **Signal:** the AI drafts the question and both ends to edit.
     - **Unsure:** one plain question with two buttons: *"Does this happen at a moment in time, or could it go either way over the years?"*
  3. The AI's call is always shown with a one-line reason, and the user can flip it.
- **"Add a signal directly"** stays as a small link for experienced users.
- **One-click fixes** on the "This reads like an event, not a signal" banner:
  - **"Move it under *{signal}* as an event".** New action `convertSignalToEvent`:
    - moves any events under the old signal
    - removes the old signal and its Matrix placement
    - toast with **Undo**
    - refuses if the signal is a Matrix axis or used by a future.
  - **"Turn it into a signal".** The AI words the question behind it and keeps the original as its first event.

---

## Phase 7: show events on the Matrix while placing

**Status:** built 2027-01-01 · **Migration:** none · **Risk:** low

As built: one rule, `strongestEvent` (`src/lib/strongest-event.ts`, with tests), is used by the Matrix (`mxStrongestEvent`), by "Help me place" (client-side, no AI), and by "Why is this signal where it is?" (server-side, as `example_event`). All three name the same event. Matrix circles, tips and the "still needs a direction" list use the question when there is one (`mxLabel`). The tip also shows on keyboard focus.

**What users see:** while placing, each signal shows its question and its strongest event:

> **Will borrowing get cheaper or dearer?**
> e.g. *Central bank raises rates twice in 2027*

**Changes:**
- **Which event:** the end's chosen headline, else the highest-impact event. On a tie, prefer one that has happened.
- **Where:**
  - tray chips: question plus event
  - circles: the question on hover or focus, and the event in the selected card (showing events on every circle would crowd the grid).
- The AI Analyst's "Help me place" and "Why is this signal here?" answers quote that event.
- **Files:** `MatrixV4.tsx`, `matrix-parts.tsx` (`mxEvents`), `page-matrix.tsx`.

---

## Order and size

| # | Phase | Size | Migration | Status |
|---|---|---|---|---|
| 1 | Rename and definitions | 1 session | none | ✅ `57a5087` |
| 2 | Research feeds drafting | 1 session | 0079 | ✅ `2663487` |
| 3 | Lead with events (review screen) | 2–3 sessions | 0080 | ✅ `15c5bc5` |
| 4 | Walk back builds on the evidence and imagines the rest | 2 sessions | 0081 | built |
| 5 | "What are you missing?" on Signals (gaps only) | 1 session | none | built |
| 6 | One "+ Add" box and one-click fixes | 1–2 sessions | none | built |
| 7 | Events on the Matrix | 1 session | none | built |

## Decisions

**Made:**
1. Start industry research by itself in onboarding: **yes** (Phase 2).
2. Let unconfirmed research feed drafting, labelled with its source: **yes** (Phase 2).
3. Review by whole card with "Keep all": **yes** (Phase 3).
4. Glossary alias "also called a driving force": **kept**, Glossary only (Phase 1).
5. **Events stay on Signals as light evidence; the walk back reuses them and imagines the rest** (this update). Signals events: at most 1 imagined per end; the "2 per end" idea is dropped.

**Still open:**
6. One "+ Add" box, with "Add a signal directly" as a small link: **yes** (built).
7. How many "💡 imagined" steps per chain: **up to 2** (built as recommended; `MAX_IMAGINED_STEPS`).
8. Reuse evidence only from the future's two axis signals (plus wildcards): **yes, to start** (built as recommended).

## Not covered yet

- **Existing projects.** Their signals keep working. Questions are filled in on request ("Word as questions"), never silently. Their chains pick up the evidence only when regenerated.
- **The sample project** should show the finished state of the review and of a chain built on evidence. It is read-only, so it runs no AI calls. Its seed (`src/lib/sample/kettlebrook.ts`) may need chain steps linked to its Signals events.
