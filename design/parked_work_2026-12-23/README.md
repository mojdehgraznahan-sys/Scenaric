# Parked work — handoff, 2026-12-23

Everything below was built, discussed or deliberately deferred in the sessions ending
2026-12-23. Written for whoever picks this up cold.

Read this file first, then `SCHWARTZ_METHODOLOGY_SKILL.md`, then
`design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md` if you are touching the Matrix.

---

## 0. Working agreement (read before you touch anything)

**Leave finished work uncommitted.** The user runs `git commit` and `git push` themselves and
reviews the diff before it becomes history. A request to build, fix or "start phase N" is never
a request to commit it. Finish, run the checks, report what changed, and stop. The one
exception is an explicit "commit and push" in that same message.

**Migrations are applied by hand**, by the user, in the Supabase web SQL editor — there is no
`supabase/config.toml` and the CLI was never linked, so nothing records which migrations have
run. Two consequences:

- Write every migration to be **safe to re-run**: `if not exists` on tables/indexes/columns,
  `create or replace` on functions and triggers, `drop policy if exists` before a policy
  (Postgres has no `create policy if not exists`), `drop view if exists` before a view. `0054`
  originally wasn't, failed on a second run, and had to be retrofitted — don't repeat that.
- The schema itself is the only source of truth for what's applied. `0041_matrix_v2_realtime.sql`
  is an empty file because its contents were applied directly to the live database.

---

## 1. Where things stand

**Branches:** `main` and `feature/initial-design-import` both at `12ce914`, pushed to origin.
Working tree clean.

**Migrations applied to BOTH dev and prod:** `0054` (Matrix v3 strategic choices), `0055`
(`force_checks`), `0056` (daily scan toggles).

**Shipped in code, never exercised in a browser anywhere:**

| Feature | Commits |
|---|---|
| Matrix v3 "Choices at stake" UI | `af2c17a`…`5ef84e0` |
| Strategic-choice drafter, grounded in the onboarding interview | `01b9fc7` |
| Force-qualification gate (Phase 1) | `bd27911`, `53132aa` |
| Per-project daily-scan toggles | `12ce914` |

The Matrix v3 work and the force gate are **live on prod** (assuming the deploy shipped — see
item 6) and have never been clicked through. The gate in particular makes a model call the
first time anyone selects a force. If something misbehaves, a Vercel rollback to `91f455b` is
safe: every migration is additive and backwards-compatible, so an older build runs fine against
the newer schema.

---

## 2. PARKED — Phase 1 verification (do this first)

**Why it matters:** the force-qualification gate is live and has never run. No model call for
step `matrix.qualify_force` has ever been made; no `force_checks` row has ever been written.
The 11 unit tests in `src/lib/force-shape.test.ts` cover only the deterministic layer.

**Why it stalled:** the Matrix page is auth-gated, the session had no browser tools, and the
sandbox (correctly) refused to let Claude `curl` an endpoint that used the service-role client.

### The walkthrough

Run the dev server, sign in, open a project's Matrix, open the browser console.

1. **Does the path run?** Select a force whose assess panel reads `Can go two ways: X or Y`
   (not the yellow "Name both ends" box). Wait ~5s, then:

   ```sql
   select s.title as force, fc.verdict, fc.source, fc.reason,
          fc.proposed_title, fc.proposed_pole_a, fc.proposed_pole_b,
          fc.evidence_for, fc.checked_title, fc.dismissed_at, fc.checked_at
   from force_checks fc join signals s on s.id = fc.signal_id
   order by fc.checked_at desc;
   ```

   Expect one row, `source = 'ai'`. That proves the model call, the validation, the upsert and
   the RLS policy together.

2. **Does the banner appear?** Select a force that is really an event — "Regional charging
   demand highly uneven" is the known example. Name both ends in the yellow box, Save. An amber
   banner should follow within seconds, naming the fault and proposing a reframe. This is the
   step most likely to expose a bug: it chains pole editor → `updateSignal` → re-qualify →
   banner.

3. **Apply the reframe.** Click *Use this wording*. Title and poles change; the edit makes the
   verdict stale, so it re-runs and the banner should clear. The row flips to `verdict = 'force'`
   with the new `checked_title` and `proposed_title` null.

4. **Dismiss.** On another flagged force, *Keep as is* → `dismissed_at` set, and it stays gone
   on reselect (but **not** across an edit — an edit writes a fresh row with `dismissed_at`
   null, by design).

### Gotcha that will read as a bug and isn't

A force whose poles aren't named produces **no verdict and no row**. `MXAssess` already shows
the inline pole editor for that case, and the model can't fairly judge force-vs-event while one
end is a placeholder. See `qualifyForceWith`'s `weak_poles` branch in
`src/lib/force-qualify-core.ts`.

### If you can't drive a browser

A throwaway route was written and then deleted. To recreate: a `GET` under
`src/app/api/cron/<name>/route.ts` (the `/api/cron/` prefix is the only one `src/middleware.ts`
exempts from the auth redirect), guarded on `process.env.NODE_ENV !== "production"`, using
`createAdminClient()` and calling `qualifyForceWith(supabase, projectId, signalId)`. Delete it
afterwards — it must never be committed. Note that calling it may need a Bash permission rule,
since it bypasses RLS.

---

## 3. PARKED — Matrix plan, Phases 2–5

Phase 1 is done. The full plan was agreed with the user; these four remain.

### Decisions already made — do not re-litigate

- **The gate guards the force, not the events.** Schwartz step 4 ranks forces. The user chose
  this explicitly over gating event quality.
- **The chat asks; the user answers.** The AI may ask a question, explain and propose a
  reframe. It must **never** write a placement or assign a rank.
  `SCHWARTZ_METHODOLOGY_SKILL.md` records step 4 as closed-book, deterministic, temp=0.
- **v3 copy is the baseline.** The screenshot that prompted this work was a stale build; the v3
  port already replaced the old "would your decision change?" wording. Rewrite on top of v3 and
  flag each change against the handoff's "port, don't redesign".

### Phase 5 + the context bug (small; do before 3 and 4)

Two live bugs found while reading, both in this area:

1. **`setMatrixAskAiContext` is never called anywhere outside the store.** Two of the Matrix's
   six Ask AI prompts ("Why is this signal a critical uncertainty?", "Are my two axes truly
   independent?") are permanently greyed out. `page-monitoring.tsx:48` shows the pattern to
   copy. Phases 3 and 4 depend on this being fixed.
2. **`explainSelectedDot` reads `matrix_dots.bucket`** — the pre-v2 star-rating model — in
   `src/lib/actions/ai-matrix-tasks.ts`. The Matrix has written `matrix_placements` since v2, so
   it explains a classification the user can no longer see. Repoint it at
   `matrix_placements_v.quadrant` plus the v3 answers (`choice_ids`, `bet`).

### Phase 2 — the words

Rewrite Matrix copy for a strategist/stakeholder audience, on top of v3. **Send the user a copy
diff for review before writing any of it** — this was agreed. Candidates identified:

| Where | Now | Proposed |
|---|---|---|
| Queue status | `Star rating` | `Needs re-answering` |
| Queue header | `Forces` | `Driving forces` |
| Pole editor | `Name both ends of this force` | `Which way could this go? Name both ends` |
| Weak-pole hint | (none) | `A force is a variable. Both ends are outcomes you could picture — never "Doesn't happen".` |
| Empty events | `No events on this force yet.` | `Nothing concrete to picture yet. Draft two front pages →` (wire to `generateForPole`) |

The two `MXPlot` axis labels already read well; leave them.

### Phase 3 — the Matrix chat

`ask-ai.tsx:257` records an earlier user decision: *"Matrix mode — fixed task menu, never
freeform … you asked for 6 canned prompts, not a chat."* The user has since asked for a chat,
so this reverses that deliberately — say so in the commit.

- Fix `setMatrixAskAiContext` first, and extend its shape with the selected force's poles,
  linked events, placement and qualification verdict.
- Add `ScenarioChatPanel` **alongside** the six task buttons — the same layout Strategy and
  Monitoring already use, so no new chat UI is written.
- New `src/lib/actions/ai-matrix-chat.ts`, following `ai-monitoring-chat.ts`'s grounded-chat +
  confirm-before-save contract. One optional `suggested_force_reframe` the user must click to
  apply. State the "may propose, may never place" rule in the file header.

### Phase 4 — per-force ranking questions

`draftRankingQuestions(projectId, signalId)` writes both questions *for this force*, grounded in
its poles, its events and the project's strategic choices. Cache them on the same content-hash
scheme `force_checks` uses (store the wording, not a hash — see `isForceCheckStale`). Fall back
to v3's generic wording whenever the draft is missing or fails; the page must never wait on a
model call to be usable. In the chat, "Walk me through ranking this force" asks Q1, renders the
**existing** choice chips, asks Q2, renders the **existing** 5-step bet. The user's click calls
`api.setPlacement` exactly as today.

---

## 4. PARKED — choices → decisions (open question, needs the user)

Prompt 6.1 of the Matrix v3 handoff says the Responses page should seed its decision list from
`strategic_choices`. **This app has no Responses page.** Everything else in that handoff is
built; this one item is not.

`MXStakes`' "Prepare responses →" currently points at `/strategy?tab=decisions`, which shows
Monitoring-raised `action_cards`. The link works; nothing seeds a decision list from the choices.

Options put to the user, still unanswered:

- **(a) A "Choices at stake" section on `/strategy?tab=decisions`** — recommended. Keeps
  user-owned forks separate from `action_cards`, which are reactive and AI-raised. No schema
  change.
- **(b) Seed the Wind tunnel** from choices alongside `initiatives`. Closest in meaning, but a
  choice is a fork with options, not a single testable option — a type mismatch.
- **(c) Extend `strategic_options` with `choice_id`.** Richest model, biggest change: touches
  the Strategy wind tab, `ai-strategy.ts`, the options CRUD and `0022`.

When asked, the user answered about where the choices *come from* (the onboarding interview,
now implemented in `src/lib/choices/draft-core.ts`) rather than where they land. **Ask again
before building.**

---

## 5. PARKED — `backfillStrategicChoices` dry run

`src/lib/actions/choices-backfill.ts` exists, has never been run, and is wired to no route or
script. Dry-run by default; `{ apply: true }` writes.

For every project with matrix placements but no strategic choices it drafts them, and pre-fills
`bet` from `plausible` (a→1, b→5, both→3) so legacy placements only need Question 1 re-answered.
It deliberately does **not** invent `choice_ids` for existing placements — only the user can say
which choices a force would change, so they keep the amber "Placed earlier with the old
question" note until re-answered.

Run `{ apply: false }` against dev first and read the report before touching prod. Note it uses
`createAdminClient()`, so triggering it needs an admin path — same constraint as item 2.

---

## 6. PARKED — confirm the prod deploy actually shipped

The token spend that prompted `0056` does not stop until the gating code is **deployed**. The
migration alone changes nothing: prod kept running code that never reads the new columns.

- **Fastest check:** Settings ▸ AI Analyst shows two new toggles, both off. If they're missing,
  `12ce914` isn't live and the 6am crons still bill as before.
- **Confirm the saving:** after 06:00, no new `ai_runs` rows for the monitoring / decision-scan
  steps.
- **Stopgap if the deploy is delayed:** remove the `indicators-monitor` and `decision-scan`
  entries from `vercel.json` and redeploy. Put them back once the gating code is live — the
  entries must stay long-term, or the toggles are wired to nothing.

`news-feed` was deliberately left alone: it is already gated on
`project_ai_settings.suggest_from_news_feeds`, but that defaults **true**, so it still runs for
every existing project. Flipping that default would silently stop news for projects relying on
it — a separate decision for the user.

---

## 7. PARKED — one-line cosmetic fix

`src/components/page-signals.tsx:579`. The "Loading your signals…" line renders *alongside* the
empty states rather than replacing them, so a loading page reads "Loading your signals…" and
"No forces in this category yet" at the same time. Confusing exactly when something is wrong.
Not urgent.

(A report of the Signals page hanging on that message was traced to a dev-server restart
stranding an open tab — a browser reload fixed it. Not an app bug. If it recurs on a server
nobody restarted, especially prod, treat it as real.)

---

## 8. Conventions worth knowing before you write code here

- **`"use server"` files may only export async functions.** Plain shared logic — row mappers,
  pure predicates, types — goes in a lib module. See `src/lib/matrix-mapping.ts`,
  `src/lib/force-shape.ts`, `src/lib/matrix-v3-mapping.ts`.
- **Client-injection pattern.** When an admin-side caller needs the same logic as a user-facing
  action, put the core in a plain module taking the Supabase client as an argument
  (`src/lib/choices/draft-core.ts`, `src/lib/force-qualify-core.ts`). An exported server action
  that accepted "use the admin client" as an argument would hand any browser an RLS bypass.
- **RLS predicates mirror exactly**, never `using (true)`:
  `project_id in (select id from public.projects where org_id = public.current_org_id())`.
- **Coordinates are computed server-side.** `place_force_v3` derives x/y and the legacy
  `impact_answer`/`plausible`; `enforce_matrix_placement_mapping` rejects any confirmed row whose
  coordinates don't match. The client half is `src/lib/matrix-v3-mapping.ts`, pinned by
  `matrix-v3-mapping.test.ts`. **If you change one, change both** — they're independent
  implementations of the same table.
- **No raw IDs in anything a user reads**, including AI free-text fields. `SYSTEM_PREAMBLE` in
  `src/lib/ai/client.ts` enforces this globally; don't undo it.
- **vitest is scoped to `src/lib/**/*.test.ts`.** A module importing `server-only` can't be
  tested — that's why the force-shape predicates were lifted out of
  `actions/force-writing-rules.ts`.
- Checks to run before reporting done: `npx tsc --noEmit`, `npx next lint --file <files>`,
  `npx vitest run`, `npx next build`.
