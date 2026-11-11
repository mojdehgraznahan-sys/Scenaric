# Claude Code: Storyline (Event chain merged in), build prompts

Paste one prompt per message, in order. These prompts **supersede the Event chains parts** of `CLAUDE_CODE_FUTURES_CHAINS_PROMPTS.md`. The Futures page, the narrative reader and Prompts 2–5 for postcards, narratives and ratings stay as written there.

**What changes**
- The old **Storyline** page (year-by-year arrows, drag to reorder, add and remove events) and **Event chains** (walk back from the end state, likelihood × impact) become one page: **Storyline**, at `/app/storyline`.
- **Layout:** one future at a time, read left to right. It starts with a **Today** card, then one column per year from S+1 to Y, then an **End state** card that shows the future's postcard headline.
- **No more than 2 events in any year.**
- **Solid arrows** follow the sequence ("made the next one possible"). **Dashed arrows** are optional extra "also leads to" links, and they only ever point forward.
- **Editing:**
  - drag a card to another year or another position
  - hover an arrow and click "+" to insert an event between two others
  - use "+ Add event" in any column that has room
  - edit, remove, link, or move an event earlier or later from the detail panel
- **Each event now carries:**
  - **`analog`**, shown as "Seen before in": a real precedent from another industry or region.
  - **`sort`**: its order within the year.
  - **`links`**: its extra outgoing arrows.

## Before you start

1. Copy **`Futures Storyline Standalone.html`** into the repo at `design/futures/` and commit it. It replaces `Futures Chains Standalone.html`.
   - It is a single file with the final UI and demo data.
   - Open it in a browser and click the **Storyline** tab.
   - Use **Reset demo** if it looks stale.
2. **Port the UI as it is. Don't redesign it.**
3. **File map (inside the standalone):**
   - **SEED (Storyline)** sets `BC.STORY_POOL` (10 curated events per future, each with an `analog`), `BC.MAX_PER_YEAR = 2`, `BC.chainSize`, `BC.spread` and `BC.buildChain`. These override the older helpers of the same names.
   - **UI (Storyline)** contains `StoryChain`, `ScForm`, `ScRate`, `ScPlot`, `scAiChain`, `scSort` and `scUi`, plus the constants `SC_L`, `SC_I` and `SC_INF`.
   - **HOST** is unchanged: `fcComplete`, `set` and `setChain(scId, events)`. `App` renders `<StoryChain … complete={fcComplete}>`.

**Rules**
- **Chain size:** `chainSize(yrs) = min(2·yrs, yrs+3)`, no more than 2 events per year, and years run from S+1 to Y. Enforce this on the server as well as in the UI.
- **Sequence:** order events by `(year, sort)`. The solid arrows are derived from that order and are never stored.
- **Links** always run from an earlier event to a later one in the sequence.
  - If an event moves so that a link would point backwards, the link is dropped. The UI already does this in `moveTo`; the server must reject backward links.
- **Removing an event** deletes its links in both directions.
- **Likelihood and impact (1–5)** belong to events. Desirability belongs to futures. Both rules are unchanged.
- Event text never contains a resolved year. The year lives only in the `year` column.

---

## Prompt 1 — Orient (read-only)

```
Open design/futures/Futures Storyline Standalone.html and read it end to end, especially the "SEED (Storyline)" and "UI (Storyline)" blocks. StoryChain is the final UI for the merged Storyline page. HOST is the only part you will replace.

Report back, making no changes:
1. Current state of /app/storyline, /app/chains, /app/canvas, /app/narrative: which routes exist, which components they render, and any redirects already in place (an earlier prompt set may have added /app/storyline → /app/chains).
2. The chain_events table (or whatever events table Event chains uses): quote the columns, constraints, and the per-year/per-chain trigger.
3. Any table the old Storyline used for edges/links between events. Quote the columns.
4. The sidebar nav definition: file, the SCENARIOS group items, and how active state is matched to the route.
5. Every link, button, deep link, onboarding step or email that points to /app/chains or /app/storyline.
```

---

## Prompt 2 — Schema delta

```
Write ONE new migration. Do not edit existing migrations.

chain_events (extend it):
- add analog text null           — "Seen before in": a precedent from another industry or region
- add sort smallint not null default 0  — order within (scenario_id, target_year, year); 0 = first
- replace the per-year trigger: at most 2 rows per (scenario_id, target_year, year)
- replace the per-chain trigger: at most min(2·yrs, yrs+3) rows per (scenario_id, target_year), where yrs = target_year - start_year
- unique (scenario_id, target_year, year, sort) deferrable initially deferred   — so a reorder can swap sorts inside one transaction

chain_event_links (new; reuse the old Storyline edges table instead if Prompt 1 found one, and tell me):
- from_event_id uuid references chain_events(id) on delete cascade
- to_event_id   uuid references chain_events(id) on delete cascade
- project_id uuid not null
- primary key (from_event_id, to_event_id)
- check from_event_id <> to_event_id
- trigger: both events share scenario_id and target_year, and (to.year, to.sort) > (from.year, from.sort). Reject otherwise.

rpc save_chain(p_scenario_id uuid, p_target_year smallint, p_events jsonb):
- p_events = ordered array of { id?, year, title, why, analog, forces, indicator, threshold, influence, move, likelihood, impact, links: [ids] }
- in one transaction: upsert the events (keep ids that exist, create new ones), set sort = position within year, delete rows not in the payload, replace the links, then drop any link that now points backward rather than failing.
- return the saved chain in the same shape.

RLS on chain_event_links: mirror exactly the predicate used on chain_events. Never `using (true)`.
Paste relrowsecurity and the policy list when done.
```

---

## Prompt 3 — generate-chain Edge Function

```
Update generate-chain. The prompt text in scAiChain (UI Storyline block) is the spec: keep its instructions and JSON shape exactly, then add the KB grounding context above it as before.

- Input { project_id, scenario_id, target_year }. n = min(2·yrs, yrs+3).
- The model must return exactly n events of { year, title, why, analog, forces[1-2], indicator, threshold, influence }.
- analog is required: one sentence naming a real precedent from another industry or region (telecoms, autos, pharma, payments, cloud, mining, energy, etc.). If an analog is missing or vague, retry once for that event only.
- Clamp years to S+1..Y and sort by year. If any year has more than 2 events, re-spread with the BC.spread rule (year = S + ceil((i+1)·yrs/n)).
- Save through save_chain with likelihood/impact null and no links.
- Seed for new projects: if the project has no KB yet, fall back to BC.STORY_POOL-equivalent curated events for the scenario's quadrant (port the pool to supabase/seed/story_pool.json). Pick evenly across the 10 to reach n, exactly like BC.buildChain.
```

---

## Prompt 4 — Port the UI

```
Port the "UI (Storyline)" block as-is into components/scenarios/storyline/:
- StoryChain.tsx, ScForm.tsx, ScRate.tsx, ScPlot.tsx, storyline.ts (scSort, scScore, scTier, SC_L, SC_I, SC_INF, constants SC_COL=208, SC_GAP=44, SC_NOW=132, SC_END=220).
- Keep every inline style, the copy, the legend, the native HTML5 drag-and-drop, the two SVG layers (dashed links under the cards, solid sequence arrows over them with an 18px invisible hit path), the hover "+" insert button, and the ResizeObserver + useLayoutEffect measuring that positions the arrows.
- Delete scAiChain on the client: "Rebuild with AI" calls generate-chain.
- "Reset" restores the curated chain (BC.buildChain-equivalent from story_pool.json).
- lib/scenarios/backcast.ts: replace chainSize/spread/buildChain with the Storyline versions and add MAX_PER_YEAR = 2.
- Delete Bc2Chains, BcEventForm and the old Storyline canvas components (page-storyline, signal-card, signal-picker-modal and the edge popover). Delete their imports.
- Page app/storyline: same header as the standalone's App with eyebrow "Scenarios · step 2 of 2 · future N of 4", title "Storyline to {Y}: {name}", the Target year select, and the back/next footer (previous future / next future, then "Decide responses" → /app/responses). Futures' primary button "Walk back from {Y}" → /app/storyline.

Keyboard and access: Esc cancels linking and the form. "← Earlier" / "Later →" in the detail panel swap the event with its neighbour (year and position), so the order can be changed without dragging. Keep both.

Diff the rendered page against the standalone at 1280px and 800px wide. At 800px the timeline scrolls horizontally inside its card, and the detail panel and the L×I card stack. The L×I plot stays at most 300px wide.
```

---

## Prompt 5 — Wire data (replace HOST)

```
In hooks/useBackcast.ts:
- chains[scId] = events for (scenario_id, current target_year) ordered by (year, sort), mapped to the UI shape: { id, sc, t: (year - S)/(Y - S), title, why, analog, forces, indicator, threshold, influence, move, L: likelihood, I: impact, links: [to_event_id…] }.
- setChain(scId, events): the UI always passes the full chain already in sequence order. Convert t → year with yearOf, then call save_chain with the array in that order. Optimistic: update local state first, roll back on error, and show the error in the toolbar note slot (the same place as "{year} already has 2 events").
- Debounce rating clicks (likelihood/impact) by 400ms per event. Drag/drop, insert, remove, link and edit save immediately.
- If a scenario has no rows for the target year: call generate-chain once, show the card at 45% opacity (the "Rebuilding…" state) until it returns, then render.
- Changing the target year loads that year's chain, or generates it if there isn't one. Never rescale an existing chain silently.
- Narrative reader "How we got here" reads the same ordered events.
```

---

## Prompt 6 — Routes, redirects and the left-hand nav

```
Routes:
- /app/storyline renders the new Storyline page.
- Permanent redirects: /app/chains → /app/storyline, /app/canvas → /app/futures, /app/narrative → /app/futures. If an earlier change added /app/storyline → /app/chains, remove it.
- Repoint every link Prompt 1 found that targets /app/chains to /app/storyline, including the Futures "Walk back" button, the Matrix "→ View storyline" link, Home/Monitoring cards and onboarding. List each change.

Left-hand sidebar: replace the groups with exactly this. Order, labels and icons matter. Everything not listed stays as it is.

  (no label)   Home                       icon Layers
  INPUTS       Knowledge Base             icon Database
               Signals                    icon Radio
  SCENARIOS    Futures      → /app/futures     icon Compass
               Storyline    → /app/storyline   icon Trending
  DECISIONS    Responses                  icon Edit3
               Strategy                   icon Target
  TRACKING     Signposts                  icon Eye
               Monitoring                 icon Activity
  ADVANCED     Drivers matrix             icon Grid
  ACCOUNT      Settings                   icon Settings

- Remove nav items Canvas, Narrative and Event chains.
- Active state: Storyline is active on /app/storyline and on the legacy /app/chains (during the redirect).
- Top-bar breadcrumb title for storyline: "Storyline". Remove the "chains" and "narrative" title entries.
- Cmd/Ctrl+1/2/3 scenario shortcuts: 1 = Futures, 2 = Storyline. Remove 3.
```

---

## Prompt 7 — Keep Decisions and Tracking working

```
Responses, Strategy, Signposts and Monitoring read chain_events. Confirm that:
- Adding analog and sort, and lowering the per-year cap to 2, changes nothing they render, apart from the event counts, which can go down.
- Existing chains with 3 events in a year: write a one-off script (NOT run automatically) that keeps the 2 with the highest likelihood × impact (ties go to the earliest created) in that year, and moves the third into the nearest year with room. If none has room, it reports the chain for manual review. Run it as a dry run and report the counts.
- Monitoring's "Storyline: phase reached" label still reads correctly. Change its copy to "Storyline: N of M events reached" based on chain_events status.
```

---

## Prompt 8 — QA checklist

```
Report pass or fail for each item, with evidence:
1. /app/storyline shows Today → one column per year S+1..Y → End state, with solid arrows following the order and a dot counter (●○) in each year header.
2. A chain of the default length obeys min(2·yrs, yrs+3). No year ever shows more than 2 cards, whether after dragging, inserting, adding, editing the year, or "Rebuild with AI".
3. Dragging a card into a full year outlines it in red and the drop is refused with "{year} already has 2 events…". Dropping on a card places the event before that card. Dropping on empty column space puts it at the end of that year.
4. Hovering an arrow shows "+". Clicking it opens the New event form with the year set to the open year nearest the middle of the gap. Saving puts the event between the two.
5. The New event form lists unused suggested events for this future. Clicking one fills in every field, including "Seen before in".
6. Link: select an event, click Link, click a later card. A dashed arrow appears. Clicking again unlinks it. Earlier cards can't be clicked. Moving a linked event earlier than its target drops the link.
7. ← Earlier / Later → swap the event with its neighbour. Remove deletes the event and its links.
8. Likelihood × impact ratings persist. The plot and Top priorities update, and clicking a priority selects that event.
9. Reload keeps the order, years, links and ratings for every future and every target year.
10. The sidebar matches Prompt 6 exactly. /app/chains, /app/canvas and /app/narrative redirect.
11. RLS: a user from another project gets zero rows from chain_events and chain_event_links, and save_chain fails for them.
```
