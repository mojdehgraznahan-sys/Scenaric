# Matrix v4: drag to place. Build plan

**Written:** 2026-12-26 · **Status:** approved direction (Recommendation 1). Sessions 1–3 built 2026-12-26 (uncommitted; manual walkthrough pending)
**Replaces:** the v3 two-question side panel (`MXAssess` in `src/components/matrix/MatrixV2.tsx`)

Read first: `design/parked_work_2026-12-23/README.md` §0 (working agreement: leave work
uncommitted; migrations are applied by hand and must be safe to re-run) and
`SCHWARTZ_METHODOLOGY_SKILL.md` (ranking forces is the team's own judgment, never the AI's).

---

## 1. Why

The Matrix is the least intuitive page in the app, even for its builder. For every force, the
side panel shows:

- a progress bar and Previous/Next
- sometimes an AI suggestion to reword the force
- a sample headline
- **Q1:** tick the strategic choices it would change
- **Q2:** a 5-step bet on which "front page" is more likely
- a verdict box, a Place button and axis buttons

Below that come a queue, a stakes list, and a legend about "star ratings".

Q1 and Q2 measure impact and uncertainty *indirectly*: impact is the count of ticked choices, and
uncertainty is the bet folded in half (1 and 5 = settled, 3 = coin toss). The user never answers
the real question, "how big, and how uncertain?"

## 2. The new page in one picture

```
 A lot ▲  ┌───────────────┬───────────────┐
          │ PLAN AROUND IT│ SHAPES YOUR   │
 How much │               │ FUTURES  ●●   │
 would it ├───────────────┼───────────────┤
 change   │ SET ASIDE     │ KEEP AN EYE   │
 your     │      ●        │ ON IT    ●    │
 plans?   └───────────────┴───────────────┘
 A little   I can call it ──────► Could go either way
            How sure are you which way it goes?

 To place (5):  [Grid capacity] [Carbon price] [Talent] …
```

- **Placing:** drag a force from the tray onto the grid, or move one already placed. No side
  panel.
- **Hover or tap a circle:** a small card shows the title, its two ends ("Grid keeps pace ↔ Grid
  becomes the bottleneck"), the number of linked events, and "Open on Signals".
- **Dropping into "Plan around it"** opens one small question: *"Which way do you expect it to
  go?"*, with the force's two ends as buttons, plus "Not sure yet".
- **Axes:** once two or more forces are in "Shapes your futures", the app suggests the two
  furthest into that corner: *"Use [A] and [B] as the two that shape your futures? · Change"*.
- Below the grid, as today: the two axis cards, the four futures, "Plan around it" and
  Wildcards.

## 3. What scenario building needs, and where each part comes from now

| Needed downstream | Read by | v3 source | v4 source |
|---|---|---|---|
| Quadrant per force | `ai-scenarios.ts`, `page-strategy.tsx:245`, `set_axes` | x/y derived from Q1/Q2 | x/y from the drag |
| Two axis forces, ends named | `ai-scenarios.ts`, Futures | panel axis buttons | suggestion banner / hover card (same `set_axes`) |
| Which way a "Plan around it" force goes | `matrix_placements_v.settled_pole`, `ai-scenarios.ts` predetermined list, `ai-matrix-tasks.ts` | `plausible` derived from bet 1/5 | `plausible` set by the "Which way?" question |
| Strategic choices a force would change | Matrix stakes list, **Strategy › Decisions "Choices at stake"** (`groupForcesByChoice`), AI task prompts | Q1 ticks → `choice_ids` | **kept, no longer set from the Matrix**; see open decision 4 |

Strategic choices as an entity stay: Strategy (`page-strategy.tsx`) and Futures
(`ai-futures.ts`) use them.

*Correction (session 1):* this table first said nothing outside the Matrix reads the choice links.
Strategy › Decisions does. So `choice_ids` is no longer tied to the position, but a drag keeps
whatever links a force already has (0068), and a later screen can still record new ones.

## 4. Database (migration `0068_matrix_v4_drag.sql`, safe to re-run)

The existing columns cover everything. `x`/`y` hold the position, and `plausible`
(`'a'`/`'b'`/`'both'`) holds the direction, which the view already turns into `settled_pole`. The
only blocker is `enforce_matrix_placement_mapping` (0054), which rejects any confirmed position
that doesn't match the v2/v3 answers.

1. `alter table public.matrix_placements add column if not exists placed_by text check (placed_by in ('drag'));`
   - Null means a v2 or v3 row; those keep their current validation unchanged.
2. `create or replace function public.enforce_matrix_placement_mapping()`, adding a **drag branch
   first**: `if new.confirmed and new.placed_by = 'drag' then …`, checked before the existing
   `choice_ids is null` legacy branch. Its checks:
   - x and y are between 0 and 100.
   - `impact_answer` matches y: `y < 30` → `completely`, `y < 50` → `somewhat`, otherwise `no`.
     It is derived, never independent, the same discipline 0054 applies.
   - x > 50 ⇒ `plausible = 'both'`.
   - x ≤ 50 ⇒ `plausible` is `'a'`, `'b'` or null (null = "not sure yet").
   - `choice_ids` and `bet` are null.
3. New `public.place_force_drag(p_project uuid, p_signal uuid, p_x numeric, p_y numeric, p_plausible text) returns public.matrix_placements`,
   security invoker. It follows `place_force_v3`'s shape and rejection rules:
   - The signal must be in the project, with both poles set.
   - It clamps x/y to 0–100, derives `impact_answer`, and forces `plausible = 'both'` when
     x > 50.
   - It upserts with `confirmed = true`, `placed_by = 'drag'` and `choice_ids`/`bet` null, and
     stamps `assessed_by`/`assessed_at`/`updated_at`.
   - Setting direction later is the same call with the same x/y.
4. `set_axes` and `matrix_placements_v` stay unchanged: `set_axes` already requires the critical
   quadrant, which a drag into "Shapes your futures" satisfies.
5. Regenerate `src/lib/supabase/types.ts`.

Existing rows are untouched. Confirmed v2/v3 placements render where they are. Unconfirmed rows
(the old backfill) render dashed until dragged.

## 5. Build steps

### Step 1: mapping helper and tests (`src/lib/matrix-v4-mapping.ts`)
Pure functions mirroring the SQL:
- `impactAnswerFromY`, `quadrantOf(x, y)`, `normalizePlausible(x, plausible)`
- `suggestAxes(placements)`: picks the two critical-quadrant forces furthest into the corner,
  scored by `(x − 50) + (50 − y)`
- `fallbackPosition(impact, direction)` for the Ask AI walk-through (Step 5)

Vitest covers every boundary (x = 50, y = 30, y = 50) so a disagreement with SQL shows up in
tests, not as a rejected placement.

### Step 2: server action and store
- `matrix-v2.ts`: `placeForceDrag(projectId, signalId, x, y, plausible)` → rpc
  `place_force_drag`.
- `store.tsx`: optimistic update of `matrixPlacements`, rolled back on error. Realtime is
  unchanged.
- `page-matrix.tsx`: `api.setPlacement` routes to it.

### Step 3: the new Matrix component (`src/components/matrix/MatrixV4.tsx`)
`page-matrix.tsx` swaps `MatrixV2` for it. Delete `MatrixV2.tsx` in the clean-up step, not now,
so a rollback is one import.

- **Plot.** Pointer-event drag inside the grid (no new library; the old DndContext was removed
  in v2). Keep `MXPlot`'s collision nudging for display only: store the drop point, not the
  nudged one.
- **Tray.** Unplaced forces as chips; drag onto the grid. For touch and keyboard users: tap a
  chip, then tap the grid.
- **Keyboard.** A focused circle moves 5% per arrow key and saves on Enter.
- **Hover card**, as described in §2.
- **Axis and quadrant labels** as in §2: plain questions on the axes, plain quadrant names (see
  §6).
- **"Which way?" popover** on any drop or move into "Plan around it". "Not sure yet" saves with
  `plausible = null` and shows a small "?" badge on the circle.
- **Axes:**
  - The suggestion banner appears when two or more forces are in "Shapes your futures" and fewer
    than two axes are set. "Change" lets the user pick via the hover card's "Use as one of the
    two" button.
  - **Moving an axis force out of the corner** (axes not locked) removes it from the axes, with
    an Undo toast.
  - **When axes are locked** (futures built), axis circles show a lock and can't be dragged; the
    hover card points to "Change axes…" (the existing `ReAxisModal`).
- **Below the grid.** Keep `MXAxisCard` (headlines) and `MXWorlds`, the Wildcards card,
  `checkAxisIndependence`, and the `BuildScenariosModal` flow, all unchanged apart from wording.
  The "Plan around it" list shows each force's settled end, or a "Which way?" button.
- **Build gate.** "Build my four futures" first checks that every "Plan around it" force has a
  direction. If not, it lists those forces with their "Which way?" buttons instead of opening the
  modal. Scenario generation needs the direction for its predetermined list.
- **Removed from the page:** `MXAssess`, `MXQueue`, `MXStakes`, the star-rating legend, the
  ranking-questions lookup, and the first-open `draftStrategicChoices` call
  (`page-matrix.tsx`). Onboarding still drafts choices for Strategy.
- `/matrix?focus=<id>` still works: it opens that force's hover card, or highlights its tray
  chip.

### Step 4: move the force-rewording suggestion to Signals
The force check (`force-checks.ts`, "Use this wording" / dismiss) currently appears only inside
`MXAssess`. Show it on the Signals page's force detail instead, since that's where forces are
edited. First check whether Signals already surfaces `force_checks`, to avoid showing it twice.

### Step 5: Ask AI on the Matrix
- **"Walk me through ranking this force"** (`ask-ai.tsx`, using `GENERIC_Q1`/`genericQ2`)
  becomes the "help me place it" path. It asks two plain questions, each answered by three
  buttons:
  - *"Would this change your plans?"* → A lot / Somewhat / Hardly
  - *"Can you tell which way it'll go?"* → End A / Could go either way / End B

  It then saves through `place_force_drag` at `fallbackPosition(...)`. The user can drag the
  circle afterwards. The placement is still the user's click, which keeps the chat's rule.
- **Prompts** in `ai-matrix-chat.ts` and `ai-matrix-tasks.ts`: replace bet / ticked-choices
  language with "position on the grid" and `settled_pole`. Keep reading `choice_ids` and `bet`
  only for legacy rows (null on drag rows).
- **Stop drafting per-force ranking questions** (`ai-ranking-questions.ts`, called from the
  store). Leave the table and its data in place.

### Step 5b: "Assumptions we're counting on" on Monitoring (added 2026-12-26)

"Plan around it" forces are the assumptions built into all four futures. If one flips, every
future is wrong at once, so they are watched on Monitoring:

- **The row.** A new row on Monitoring, next to the existing "Wildcards · watched" row. It lists
  every confirmed force in the top-left quadrant (`matrix_placements_v.quadrant =
  'predetermined'`), each with its expected end (`settled_pole`). A force with no direction yet
  shows "Which way? · set on the Matrix" with a link (`/matrix?focus=<id>`).
- **"Under pressure."** A force is flagged when an event linked to its **opposite** end
  (`event_signal_links.side`) has happened, or has been added since the direction was set
  (`assessed_at`). The flag reads: "Your assumption that '<expected end>' is under pressure: <event
  title>". Use plain data only, no AI call. Possible (not yet happened) events count as softer
  "worth watching" rather than "under pressure".
- **Wildcards** stay where they are on Monitoring; nothing changes there.
- **Check first** how Monitoring loads its data (`page-monitoring.tsx`, its server action), so the
  new row reuses that path rather than adding another round trip.

### Step 6: wording on this page (see §6)

### Step 7: checks
- tsc, lint, vitest (new `matrix-v4-mapping.test.ts`; the v3 tests stay, since legacy rows still
  validate).
- `next build`, run in a separate copy if `next dev` is running, because they share `.next`.
- Manual walkthrough:
  1. Drag from the tray into each quadrant.
  2. Drop into "Plan around it" and answer "Which way?".
  3. Pick "Not sure yet", then try to build.
  4. Accept the axis suggestion.
  5. Move an axis force out, then Undo.
  6. Build futures; check that axis circles are locked.
  7. Use the Ask AI walk-through.
  8. Open `/matrix?focus=`.
  9. Load a project with old v3 placements and an old dashed backfill dot.
  10. Use keyboard-only placement.

## 6. Wording (part of the app-wide move from "scenarios"/"worlds" to "futures")

| Today | v4 |
|---|---|
| Impact × Uncertainty Matrix | Sort your forces |
| "For each force, tick the choices…" (subtitle) | Drag each force to where it belongs. The ones that would change your plans most, and that could go either way, shape your four futures. |
| Critical uncertainty | Shapes your futures |
| Predetermined | Plan around it |
| Monitor | Keep an eye on it |
| Background | Set aside |
| Scenario axes | The two that shape your futures |
| Four worlds | Your four futures |
| "What the front page looks like in each. No world is more likely than another." | What the front page looks like in each. No future is more likely than another. |
| Predetermined · holds in every world | Plan around it · true in every future |
| Placed by star rating — confirm (legend) | From an earlier version. Drag to confirm. |

The rest of the app ("SCENARIOS" nav group label, Strategy, the Futures page, the rebuild
modals, AI-generated text) gets its own consistent pass afterwards. It's not part of this build.

## 7. Open decisions (ask before or during the build)

1. **What do users call a "force"?** This page says "forces", to match Signals. Onboarding now
   says "big unknowns" instead. The recommendation is to keep "forces" here for now and settle
   the word app-wide in the terminology pass.
2. **Moving an axis force out of the corner:** remove it with an Undo toast (recommended), or ask
   first with a confirm dialog?
3. **Free position vs snapping to quadrant centres:** free placement is recommended. The
   position within a quadrant then only matters for the axis suggestion, which is a nice way for
   the team to say "this one more than that one".

4. **Where to ask "which of your choices would this force change?"** Without it, Strategy ›
   Decisions' "Choices at stake" stops growing for newly placed forces. Options:
   - **(a)** Ask it on Strategy › Decisions, per choice: "Which forces would change this?" The
     question then sits where its answer is used. (Recommended.)
   - **(b)** Add it as an optional line in the Matrix hover card.
   - **(c)** Let the AI propose the links for the team to confirm.

## 7b. Done after session 2 (bug fixes, 2026-12-26)

- **Grid:** tooltips render outside the grid, which crops them. The grid fills the page width,
  and its height follows the window.
- **Locked axes:** they can move within the top-right corner. Dropping one outside it snaps back
  with "Change axes…". The lock is a drawn badge, not an emoji.
- **"Change axes" dialog rewritten** (`reaxis-modal.tsx`). The old port saved nothing: it only
  changed browser state. Its "signal migration" confidence was a hash of ids, and its
  "9 signals · 12 links" was hard-coded. Now it:
  - lists every top-right force, including unconfirmed ones, which are confirmed when picked
  - runs the independence check, then the AI preview
  - builds the new futures with `buildScenarios`, then archives the old four, so nothing is
    deleted
- **Still open:**
  - The Build dialog names first-time futures from a random name pool (`pickNames`), overriding
    the AI's names.
  - There is no "Past futures" view for archived futures.
  - Done: the "Plan around it" and Wildcards sections were removed from the Matrix (decided
    2026-12-26). The purple "?" stays, and one line under the grid lists the forces still missing
    a direction; it is emphasised when "Build my four futures" needs them.
- **Also fixed:**
  - The pair check (`assertAxisCandidates`) and Strategy's "Plan around it" reads
    (`src/lib/predetermined.ts`) now use today's grid instead of the retired `matrix_dots` buckets.
  - The futures AI receives each force's expected end.
  - Future names come from the AI, not a stock pool.
  - Both build dialogs show progress while the AI works.

## 7c. Session 3 (2026-12-26)

- **Force check on Signals.** `force-card.tsx` gets a `ForceCheckBanner`. `page-signals.tsx`
  forms missing verdicts in the background, one force at a time (cached per wording), and
  skips forces with weak ends.
- **Ask AI.** "Help me place this force" asks two plain questions with three buttons each, then
  calls `setMatrixPlacementDrag` at `fallbackPosition`. A tapped tray chip counts as the
  selection.
- **AI prompts.** The Matrix chat and "Why is this force where it is?" now describe drag
  placements in plain quadrant names.
- **Monitoring.** `monitoring/assumptions-card.tsx` shows each assumption as Under pressure,
  Worth watching, Holding or Which way?. It uses plain data and no AI call, and appears in both
  Monitoring layouts.
- **Build dialog.** The wording moves to "futures", and the "Best case" tag is removed.
- **Removed:**
  - `MatrixV2.tsx`; its shared parts are now in `matrix-parts.tsx`
  - the ranking-question code (`ranking-questions*.ts`, `ai-ranking-questions.ts`, with the
    `ranking_questions` table left in place)
  - the store's v2/v3 placement setters and the `placeForce` / `placeForceV3` actions
  - the dead re-axis undo in `global-toast.tsx`
- **Not done:** the app-wide "scenarios" → "futures" pass (nav group label, Strategy, Futures,
  Home); "Past futures" view; the choice-links question (open decision 4).

## 8. Size

About three focused sessions:
1. Migration, helper, server action and store.
2. The new Matrix component.
3. Signals and Ask AI moves, the Monitoring "Assumptions" row (Step 5b), wording, clean-up and
   the walkthrough.

The user applies the migration by hand in the Supabase SQL editor, on dev first, before Step 2
can be exercised.
