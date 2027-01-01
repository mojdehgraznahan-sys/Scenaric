# Signals and events: a simpler flow for people new to the method

**Written:** 2027-01-01 · **Status:** planned, not started · **Trigger:** beta feedback

## Why

Beta users said two things:

1. The word **"force"** doesn't land. Use **"signal"** everywhere.
2. The difference between a **signal** and an **event** is hard to grasp.

A review of the whole journey, from onboarding to the Matrix, found a bigger problem behind the second point. The app's value is that the AI helps people see **events they wouldn't think of themselves**. Today the AI holds back exactly there:

- **Onboarding research is ignored when signals are drafted.** The industry research panel stores what it finds as *unconfirmed* suggestions (`research_suggestions`). `suggestForces` only reads *confirmed* Knowledge Base insights. So a user who runs research in onboarding and then clicks "Draft my driving forces" gets signals that don't use it.
- **Events come last and in small numbers.**
  - They are drafted only after each suggested signal is confirmed, one at a time.
  - Each signal gets at most 1 grounded and 1 imagined event per end, and the drafting uses no web sources.
  - Each event is then accepted one at a time.
- **The "what are we missing?" tools are hidden.** "Scan for driving forces (web)", "Scan for missing forces" and "Force or event?" exist, but only inside the AI Analyst panel.
- **Users must know the method before they start.** Signals has two buttons, "Add force" and "+ Add event". A new user has to know which one to press.
- **Users judge abstractions first.** A new user is asked to review "Pace of enterprise AI adoption: slow ↔ fast" before seeing anything concrete. People new to the method think in events ("A competitor launches an AI-only service at half your price"), not in variables.

## The idea in one line

**Lead with events.** Users react to concrete things that could happen. The AI groups them under signals, each worded as a plain question with two possible answers.

## Terms (one definition, used everywhere)

| Term | Definition shown to users | Example |
|---|---|---|
| **Signal** | A question about your future that could go two ways by {horizon}. | *Will customers pay more for speed, or less?* (Pay less ↔ Pay more) |
| **Event** | Something that happens, or could happen, and pushes a signal one way. | *A competitor launches a same-day service at no extra cost.* |

- Each definition appears with an example from the user's own industry (`src/lib/examples.ts`).
- The Glossary entry becomes **"Signal (also called a driving force)"**, so people who know the method can match the two terms.
- The nav stays **"Signals"**. The Matrix places signals (only a signal has two ends, so only a signal can be an axis), so the noun has to stay.

## What stays the same

- Nothing becomes a real signal or event until the user keeps it. The AI drafts; the user decides.
- Every AI suggestion says where it came from: **your story**, **your documents**, **research** (with a link) or **AI idea**.
- No database names, routes or code identifiers change in the rename. The code already calls these "signals"; only the on-screen text says "force".

---

## Phase 1: rename Force to Signal, and one set of definitions

**Size:** 1 session · **Migration:** none · **Risk:** low

**What users see:** "signal" wherever they used to see "force", and the same two definitions everywhere.

**Changes:**

- **On-screen text**, about 37 files, including:
  - Signals page and its pop-ups:
    - `add-force-modal.tsx`: "Add a signal", "New signal from this event"
    - `force-card.tsx`: "This reads like an event, not a signal."
    - `inbox.tsx`: "Events not tied to a signal yet"
  - Matrix, Strategy ("3 SIGNALS"), Monitoring ("Fits no signal. Add the signal"), Knowledge
  - Home tile ("Forces" becomes "Signals"), Settings, onboarding
  - Glossary (`src/lib/glossary.ts`) and the landing page (`src/app/page.tsx`)
  - AI Analyst labels in `ask-ai.tsx`:
    - "Signal or event?"
    - "Scan for missing signals"
    - "Why is this signal where it is?"
    - "Help me place a signal"
- **AI text users read**, about 25 prompt files (`ai-forces.ts`, `ai-suggest-forces.ts`, `ai-draft-events.ts`, `ai-matrix-chat.ts`, `ai-signals-sharpen.ts`, `force-writing-rules.ts` and others):
  - Change the words inside user-facing output fields (reasons, rationales, chat answers) to "signal".
  - Add one shared line to the rules: *"In anything the user reads, call these signals, never forces."*
  - The persona and method wording the model reads internally can keep "driving force" where it helps the model.
- **Definitions:** every subtitle, pop-up intro and empty state uses the two definitions above.
- **Check for leftovers** with a test: grep the rendered strings in components for `\b[Ff]orces?\b`. It should return nothing except comments and code identifiers.

**Checks:** tsc, lint, vitest, `next build`. Then look at Signals, Matrix, Strategy, Monitoring, Home and the Glossary in a browser.

---

## Phase 2: research feeds the drafting

**Size:** 1 session · **Migration:** possibly one small one (see below) · **Risk:** low to medium (cost)

**What users see:** the first signals and events draw on industry research as well as their own answers. Research-based items are labelled "From research" with a link to the source.

**Changes:**

- **Research starts on its own.** At "Start the story" in onboarding, begin `researchIndustry` in the background. Onboarding takes about 8 minutes, which is time for it to finish.
  - It keeps the existing limit of 3 runs per project per hour.
  - The research panel still shows the findings and still lets the user run it again.
- **Drafting reads the research.** `suggestForces` and `draftEventsForForce` also read the project's latest `research_suggestions` with status `suggested`. They don't require the user to confirm those in the Knowledge Base first.
  - Add a fourth basis, `research`, next to `story`, `knowledge_base` and `wider_view`/`imagined`.
  - Every research-based item must cite its finding, and the card shows the source link.
- **Wait for the research.** If the user clicks "Draft my signals" before research finishes, wait up to about 20 seconds with a clear message ("Finishing your industry research…"). After that, draft without it.
- **Migration check:** if `force_proposals.basis` or `event_proposals.basis` has a CHECK constraint, add `research` to it in a small migration (the user runs it). Also add a nullable `research_suggestion_id` to both proposal tables so the source link survives.

**Cost:** one web research run per new project. Today it runs only when the user clicks.

---

## Phase 3: lead with events (one review screen)

**Size:** 2–3 sessions · **Migration:** yes, small · **Risk:** medium (the biggest change to the flow)

**What users see:** after onboarding they land on one screen, **"Here's what could shape your future"**:

```
┌──────────────────────────────────────────────────────────────────────┐
│ Will customers pay more for speed, or less?          [Keep] [Remove] │
│ From your story · 1 from research                                    │
│                                                                      │
│  ← Pay less                          Pay more →                      │
│  • A rival makes same-day delivery   • Shoppers pay a premium for    │
│    free for members (research ↗)       2-hour slots (your story)     │
│  • 💡 Big-box retailers bundle       • 💡 Insurers start pricing     │
│    delivery into subscriptions         in late-delivery risk         │
└──────────────────────────────────────────────────────────────────────┘
          … 7 more cards …                                [Keep all]
```

- **Each signal is a question**, with concrete events under each answer. The user judges things that could happen, not abstract variables.
- **Events are drafted before the user reviews.** Today they wait for each signal to be confirmed.
- **Keep or remove whole cards,** and use **Keep all** when happy. Inside a card, each event can be removed on its own.
- **Keeping a card creates the signal and its kept events in one step.**
- **After this screen,** the Signals page is the same cards, now real. It has the same layout, so there is nothing new to learn.

**Changes:**

- **Wording as a question:**
  - Add `question` to the drafting output, together with the existing title and two ends. The question is *derived from* the two ends, so it never contradicts them.
  - Store it as `signals.question` (nullable) and `force_proposals.question`.
  - The card shows the question, with the title underneath in small print. Existing signals without a question show their title as today. An optional "✦ Word as a question" backfill fills them in.
- **Draft events with the signals, not after:**
  - Once `suggestForces` has written its proposals, run `draftEventsForForce` for each one at the same time, with a limit on how many run at once.
  - `event_proposals` today points at a real signal (`signal_id`). Add a nullable `force_proposal_id` so events can hang off a suggested signal before it's kept.
  - `confirmForceProposal` then moves those event proposals to the new signal.
- **Review in bulk:**
  - Add a `keepForceProposals(projectId, ids, removedEventProposalIds)` action. It creates the signals, moves the kept event proposals into real events (linked to the right end) and dismisses the removed ones, in one go.
  - It returns `{ ok:false, error }`, not a thrown error.
- **Rework the page:**
  - The review screen replaces today's "Suggested forces to review" list in `inbox.tsx` (`GroupProposals`).
  - The existing event draft row (`DraftRow`) in `force-card.tsx` is reused under each end.
- **Progress while drafting:** "Drafting your signals… (3 of 8 have events)". Cards appear as they're ready, so nobody stares at a blank screen.

**Migration:** `signals.question`, `force_proposals.question`, `event_proposals.force_proposal_id` (all nullable). The user runs it.

---

## Phase 4: make the AI actually imaginative

**Size:** 1–2 sessions · **Migration:** none expected · **Risk:** medium (cost, and the quality of the ideas)

**What users see:** more "💡 you might not have thought of this" events, and a short **"What are you missing?"** section at the bottom of the review screen and the Signals page.

**Changes:**

- **More imagined events.** In `draftEventsForForce`, raise the cap from 1 to **2 imagined events per end** (at most 4 per end in total). Grounded events still come first, so imagined ones never outnumber evidence when there is evidence.
  - Each imagined event keeps its one-line "why this matters to *your* decision" and the early sign to watch for. The prompt already asks for both.
- **"What are you missing?"** runs once after the first review, then on request. It does three things:
  - **Finds empty areas:** if a whole area (Social, Technology, Economic, Ecological, Political) has no signal, it suggests one, for example "Nothing on regulation yet. Here's one to consider."
  - **Names 3–5 wildcards across the whole project:** unlikely events that would change everything, each tied to the signal it would shake.
  - **Finds events already happening:** a web search for recent real events that push the user's kept signals, with source links.

  This reuses `runFindScan` / `runMacroTrendSweep` (web) and `draftEventsForForce` (imagined). The results land as proposals on the same cards. The AI Analyst keeps its entries, now under the new names.
- **Show the value plainly.** A line on the review screen: *"11 of these 27 events came from outside your own answers."* This shows users what the AI added.

**Cost:** one web scan and one wildcard call per project at set-up, then on request. Reuse the existing limits on AI runs.

---

## Phase 5: one "+ Add" box, and the AI sorts it

**Size:** 1–2 sessions · **Migration:** none · **Risk:** low to medium

**What users see:** one **"+ Add"** button on Signals: *"What have you noticed, or what could happen?"* They never have to choose between "signal" and "event".

**Changes:**

- **A single add pop-up** replaces `add-force-modal.tsx` and `add-event-modal.tsx` as the entry point. Both stay as the two possible outcomes.
  1. **Free checks first**, using the rules already in `src/lib/force-shape.ts`: a year or a direction word ("accelerates", "stalls") means it's most likely an event.
  2. **One AI call** that combines `suggestForceForEvent` with the signal-or-event check from `ai-signals-sharpen.ts`. It returns one of:
     - **Event:** "Pushes *Cost of borrowing* toward *expensive*". If nothing fits, it offers to draft a new signal from it.
     - **Signal:** the AI drafts the question and both ends to edit.
     - **Unsure:** one plain question with two buttons: *"Does this happen at a moment in time, or could it go either way over the years?"*
  3. The AI's call is always shown with a one-line reason, and the user can flip it ("No, it's a signal").
- **"Add a signal directly"** stays as a small link for experienced users.
- **One-click fixes** on the existing "This reads like an event, not a signal" banner (`ForceCheckBanner` in `force-card.tsx`):
  - **"Move it under *{signal}* as an event".** The check already names the signal in `evidenceFor`. This needs a new action, `convertSignalToEvent`:
    - It creates the event, links it to the right end and moves any events that were under the old signal.
    - It removes the old signal and its Matrix placement, then shows a toast with **Undo**.
    - If the signal is a Matrix axis or used by a future, it refuses with a clear message.
  - **"Turn it into a signal".** The AI rewrites the entry as the question behind it, for example "Fed raises rates in 2027" becomes "Will borrowing get cheaper or dearer?", and keeps the original as its first event.

---

## Phase 6: show events on the Matrix while placing

**Size:** 1 session · **Migration:** none · **Risk:** low

**What users see:** when placing signals, each one shows its question and its strongest event, so the user is judging something concrete:

> **Will borrowing get cheaper or dearer?**
> e.g. *Central bank raises rates twice in 2027*

**Changes:**

- **Which event to show:** the end's chosen headline if there is one (Matrix headlines), otherwise the event with the highest impact. Prefer an event that has happened over one that could happen, when impact is equal.
- **Where it shows:**
  - **Tray chips** (signals not placed yet): question plus event, in two lines.
  - **Circles on the grid:** the question on hover or focus, and the event in the card that opens when selected. Showing events on every circle would crowd the grid.
- **The "Help me place" and "Why is this signal here?" answers** in `ask-ai.tsx` quote that event too.
- **Files:** `MatrixV4.tsx` (tray and selected card), `matrix-parts.tsx` (reuse `mxEvents`), `page-matrix.tsx` (pass events through; already loaded).

This can ship any time after Phase 1. It gets better once Phase 3 adds questions.

---

## Order and size

| # | Phase | Size | Migration | Depends on |
|---|---|---|---|---|
| 1 | Rename and definitions | 1 session | none | — |
| 2 | Research feeds drafting | 1 session | maybe, small | 1 |
| 3 | Lead with events (review screen) | 2–3 sessions | yes, small | 1, 2 |
| 4 | More imagination and "What are you missing?" | 1–2 sessions | none | 3 |
| 5 | One "+ Add" box and one-click fixes | 1–2 sessions | none | 1 |
| 6 | Events on the Matrix | 1 session | none | 1 (better after 3) |

Quick wins: **1, 2 and 6**. Biggest change for users: **3**.

## Decisions needed

Each has a recommendation. Confirm or change them before the phase that needs it.

1. **Start industry research by itself in onboarding?** Recommend **yes**. (Phase 2)
2. **Let unconfirmed research feed drafting, labelled with its source?** Recommend **yes**. (Phase 2)
3. **Imagined events per end:** recommend **2**, up from 1. (Phase 4)
4. **Review by whole card with "Keep all"**, instead of confirming each signal and each event? Recommend **yes**. (Phase 3)
5. **One "+ Add" box**, with "Add a signal directly" as a small link? Recommend **yes**. (Phase 5)
6. **Glossary alias** "also called a driving force": recommend **keep**, in the Glossary only. (Phase 1)

## Not covered yet

- **Futures and event chains.** Only a light check was done. Chain drafting picks from the project's existing signals and never invents new ones. Once Phase 3 is in, check whether chains should also offer "💡" events.
- **Existing projects.** Their signals keep working as they are. The question wording is filled in on request (Phase 3 backfill), never silently.
- **The sample project** must show the new review screen in its finished state. It is read-only, so it runs no AI calls.
