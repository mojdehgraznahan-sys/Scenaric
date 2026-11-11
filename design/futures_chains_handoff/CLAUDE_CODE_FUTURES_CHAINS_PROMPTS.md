# Claude Code: Futures + Event chains — self-contained build prompts

These prompts build the two new **Scenarios** pages and retire three old ones. Paste one prompt per message, in order.

- **Futures** (`/app/futures`): AI writes four futures from the Knowledge Base. They're laid out as postcards on the 2×2 of critical uncertainties. Each postcard opens a full **narrative reader**: story, a day in the target year, customers / competitors / regulators, what it means for the company, how we got here, and early signs. Users rate each future's desirability from 1 to 5.
- **Event chains** (`/app/chains`): one future at a time. Walk back from the target year to today through a chain of causally linked events. Rate each event's likelihood × impact.

**Replaces:** Canvas, Storyline, Narrative. **Unchanged:** Decisions (Responses, Strategy), Tracking (Signposts, Monitoring). They keep working because the chain events and desirability ratings feed them in the shapes they already read.

## Before you start

1. Copy **`Futures Chains Standalone.html`** into the repo at `design/futures/Futures Chains Standalone.html` and commit it. It is one file with the final UI and demo data. Open it in a browser and use the top tabs to switch between the two pages.
2. Claude Code **ports** the UI and does not redesign it. Its job:
   - copy the component code as-is (the UI block)
   - build the tables and Edge Functions
   - replace the HOST block (`fcComplete`, `set`, `setChain`) with Supabase

**File map (inside the standalone):**
- SEED: `window.BC` (`PROJECT`, `SCENARIOS`, `POSTCARDS`, `NARRATIVES`, `AXES`, `QUAD`, `GRID_ORDER`, `SIGNALS`, `DESIR`, event `POOL`), plus pure helpers (`fmt`, `yearOf`, `yearOptions`, `chainSize`, `spread`, `buildChain`, `yearCounts`, `desirClass`)
- UI: `Bc2Futures`, `Bc2Postcard`, `Bc2Desir`, `Bc2Generating`, `Bc2NarrativeReader`, `Bc2Chains`, `Bc2Rate`, `Bc2Plot`, `BcEventForm`, `bcUi`, plus the three prompt builders `bc2AiPostcard`, `bc2AiNarrative`, `bc2AiChain`
- HOST: `fcComplete(kind, prompt)`, `App` with `set(patch)` and `setChain(scId, events)`. Each has a BACKEND comment.

**Rules that hold everywhere**
- **Text is stored with tokens.** `{Y}` = target year and `{S}` = start year. Render through `BC.fmt`. Never store a resolved year inside prose, so changing the target year rewrites every story correctly.
- **No probability on futures.** Futures get a *desirability* rating (1–5), never a likelihood. Likelihood and impact live on **events** only.
- **Chain size rule:** `chainSize(yrs) = min(3·yrs, yrs+2)`, never more than 3 events in one year, and years run from S+1 to Y. Enforce it on the server too.
- **Postcard ↔ narrative stay in sync.** Regenerating a postcard regenerates its narrative in the same request. "Regenerate all" resets both.
- **Every AI output is grounded** in the project's Knowledge Base, and the "Early signs, today" items cite real signals.

---

## Prompt 1 — Orient (read-only, no changes)

```
Open design/futures/Futures Chains Standalone.html and read it end to end. It is the complete, final UI for two pages: Futures and Event chains. SEED is demo data in the exact shapes the UI expects. UI is the component code. HOST is an in-memory stand-in with three seams: fcComplete, set and setChain, each with a BACKEND comment.

Then inspect this repo and report back, making no changes:
1. The current Canvas, Storyline and Narrative pages: routes, components, the tables they read/write, and any nav items, links or redirects that point at them.
2. The scenarios table (id, name, color, tagline, quadrant / axis poles?) and where the two critical-uncertainty axes are stored. Quote the columns.
3. Where the project's horizon, focal question and company name live.
4. What Responses (Decisions), Strategy, Signposts and Monitoring read for "events" and for scenario desirability/stance. Quote the table, columns and any enum values ('want'|'live'|'avoid'?).
5. Any existing events table: columns for title, why, forces, indicator, threshold, influence, scenario link, timing.
6. The Knowledge Base / signals tables an Edge Function can ground on, and any existing LLM Edge Function (how it grounds and cites).
7. The RLS membership predicate on `scenarios` (quote it).
```

---

## Prompt 2 — Schema

```
Write ONE new migration. Do not edit existing migrations. Where Prompt 1 found an existing table holding the same data, EXTEND it instead of creating a duplicate, and tell me which ones you reused.

futures_state (one row per project):
- project_id uuid primary key references projects(id) on delete cascade
- target_year smallint null      — null = first option from yearOptions(horizon, start)
- generated_at timestamptz null  — null means "not generated yet"; drives the Generating screen
- chain_scenario_id uuid null references scenarios(id) on delete set null  — the last chain the user had open

scenario_postcards (one per scenario):
- scenario_id uuid primary key references scenarios(id) on delete cascade, project_id
- headline text, story text, day text, us text   — all may contain {Y} / {S}
- updated_by text check in ('ai','user'), updated_at

scenario_narratives (one per scenario):
- scenario_id uuid primary key references scenarios(id) on delete cascade, project_id
- story jsonb not null      — array of paragraph strings (3)
- life jsonb not null       — [[label, text], ...] e.g. Customers / Competitors / Regulators
- us_up jsonb not null, us_down jsonb not null   — arrays of short strings
- postcard_headline text    — the headline this narrative was written for (staleness check)
- updated_by text check in ('ai','user'), updated_at

scenario_ratings:
- scenario_id uuid primary key references scenarios(id) on delete cascade, project_id
- desirability smallint null check between 1 and 5, rated_by uuid, rated_at
- generated column stance text: 'want' if >=4, 'live' if =3 or null, 'avoid' if <=2   — this is what Decisions reads (matches BC.desirClass)

scenario_early_signs: scenario_id, signal_id references <signals table from Prompt 1>, sort smallint, primary key (scenario_id, signal_id)

chain_events (reuse the existing events table if Prompt 1 found one; add the missing columns):
- id uuid pk, project_id, scenario_id not null, target_year smallint not null, start_year smallint not null
- year smallint not null check (year > start_year and year <= target_year)
- title text not null, why text, forces text[] default '{}', indicator text, threshold text
- influence text not null check in ('high','some','none'), move text
- likelihood smallint null check between 1 and 5, impact smallint null check between 1 and 5
- created_by text check in ('ai','user'), sort smallint
- trigger: at most 3 rows per (scenario_id, target_year, year); at most min(3·yrs, yrs+2) rows per (scenario_id, target_year)

RLS: enable on every new table. For select/insert/update/delete, mirror EXACTLY the predicate on `scenarios`. Never `using (true)`.
Seed nothing in the migration. When done, paste relrowsecurity for each table and the policy list.
```

---

## Prompt 3 — Edge Functions (AI)

```
Create three Edge Functions. Each one takes { project_id, scenario_id, target_year }, loads the scenario, its axis poles, the focal question, company and horizon, and grounds the prompt in the project's Knowledge Base (top signals for this scenario's quadrant, same retrieval the existing LLM function uses). The prompt text inside bc2AiPostcard, bc2AiNarrative and bc2AiChain in the standalone is the spec: keep its instructions and its JSON shape exactly, and add the KB context above it.

1. generate-postcard → { headline, story, day, us }. Writes scenario_postcards (updated_by 'ai'). Then calls generate-narrative internally with the new headline, in the same request, and returns both.
2. generate-narrative → { story[3], life[[label,text]x3], us:{up[2],down[2]} }. Writes scenario_narratives with postcard_headline = current headline.
3. generate-chain → array of exactly chainSize(target_year - start_year) events with { year, title, why, forces[1-2], indicator, threshold, influence }. Clamp years to S+1..Y. If any year has more than 3 events, re-spread with the same rule as BC.spread. Replace the chain_events rows for (scenario_id, target_year), keeping likelihood/impact null.

Also: generate-futures { project_id } runs generate-postcard for all four scenarios, picks 3 early-sign signals per scenario into scenario_early_signs, and sets futures_state.generated_at. The Generating screen's four steps map to these phases. Stream progress if the existing infra supports it; otherwise hold each step for at least 600ms on the client.

Rules: always use the literal {Y} token for the year in prose. Reject and retry once if the JSON doesn't parse. Never invent signals for early signs: they must be existing rows.
```

---

## Prompt 4 — Port the UI

```
Port the UI block from the standalone into the app, as-is:
- components/scenarios/futures/  → Bc2Futures, Bc2Postcard, Bc2Desir, Bc2Generating, Bc2Stamp, Bc2NarrativeReader
- components/scenarios/chains/   → Bc2Chains, Bc2Rate, Bc2Plot, BcEventForm
- lib/scenarios/backcast.ts      → the pure helpers from SEED (fmt, yearOf, yearOptions, horizonRange, chainSize, spread, buildChain, yearCounts, desirClass) and the constants DESIR, GRID_ORDER, QUAD. Same names, typed.
- Keep bcUi, every inline style, the copy, the class names (.card, .btn, .input, .bc-wrap, .bc2-*) and the container queries. Add the .bc2-* and .bc-node CSS from the standalone's <style> to the global stylesheet.
- Replace window.BC reads with props or a hook (useBackcast). Delete the bc2Ai* prompt builders on the client; those prompts now live in the Edge Functions.
- Pages: app/futures and app/chains render the same header as the standalone's App (eyebrow, title, focal question, Target year select, back/next footer). Use the same back/next labels: Futures → "Walk back from {Y}"; chains step through the four futures, then "Decide responses" → /app/responses.

Do not change the look. Diff the rendered pages against the standalone at 1280px and 800px wide, and fix any drift.
```

---

## Prompt 5 — Wire data (replace HOST)

```
Build hooks/useBackcast.ts with the exact contract the HOST block gives the UI:
- st = { futuresReady, destYear, desir: {scId: 1-5}, postcards: {scId: {...}}, narratives: {scId: {...}}, chainSc }
- set(patch): for each key in patch, write to its table. desir → scenario_ratings, postcards → scenario_postcards (updated_by 'user'), narratives → scenario_narratives, destYear → futures_state.target_year, chainSc → futures_state.chain_scenario_id, futuresReady:false → call generate-futures.
- chains: {scId: events[]} for the current target year. If a scenario has no rows for that year, show BC.buildChain-equivalent placeholders? NO: call generate-chain once, show the Building-chain state, then render.
- setChain(scId, events): replace the rows for (scenario_id, target_year) in one transaction (rpc save_chain). Events carry t (0..1) in the UI: convert with yearOf on save and back with (year - S)/(Y - S) on load.
- Regenerate on a postcard → generate-postcard (which also rewrites the narrative). Regenerate in the reader → generate-narrative only. "Regenerate all" → generate-futures.
- Optimistic updates for ratings, edits, likelihood and impact. Roll back and show the existing inline error copy on failure.
- Early signs in the reader come from scenario_early_signs joined to signals (title only).
- Changing the target year: postcards and narratives re-render through fmt with no AI call. Chains load the rows for the new year, or generate them if there are none.
```

---

## Prompt 6 — Retire Canvas, Storyline, Narrative

```
Remove the Canvas, Storyline and Narrative pages:
- Delete their routes and components, and every import of them.
- Add permanent redirects: /app/canvas → /app/futures, /app/storyline → /app/chains, /app/narrative → /app/futures.
- Sidebar SCENARIOS group = exactly: Futures, Event chains. Leave every other group as it is.
- Search the codebase for links, buttons, deep links, emails and onboarding steps that point at the three old pages, and repoint them (narrative → futures, storyline → chains, canvas → futures). List each change.
- Data: write a one-off migration script (NOT run automatically) that copies any existing narrative text into scenario_narratives.story (split on blank lines) and any storyline events into chain_events, and marks them updated_by 'user'. Report the row counts from a dry run. Do not drop the old tables in this change.
```

---

## Prompt 7 — Keep Decisions and Tracking working

```
Responses, Strategy, Signposts and Monitoring must not change. Make them read the new sources:
- Events: they read chain_events for the current target year (all four scenarios), exposed through the same view/columns they use today. If they read an older events table, create a view with that name and shape over chain_events, and map likelihood/impact to their scale if it differs.
- Desirability/stance: read scenario_ratings.stance ('want'|'live'|'avoid'). An unrated scenario counts as 'live', the same as BC.desirClass.
- Default stance per event keeps the existing defaultStance(ev, desir) rule.
Run each of the four pages against the seeded demo project and confirm they render the same counts and cards as before. List anything that changed.
```

---

## Prompt 8 — QA checklist

```
Check every item and report pass or fail with evidence:
1. First visit to Futures shows the 4-step Generating screen, then four postcards on the 2×2 with axis labels. At ≤640px the grid is a single column and the axis labels are hidden.
2. Rating a postcard (1–5) updates its #rank badge and the "N to rate" counter. The rating persists after reload.
3. "Read narrative" and "Read all narratives" open the reader. The tabs and prev/next switch futures and scroll to the top. The reader sits above every floating button (z-index above Ask AI).
4. Editing the narrative: a blank line splits paragraphs. Save persists; Cancel discards.
5. Regenerating a postcard rewrites its narrative too: the headline and story agree.
6. Changing the target year rewrites every "{Y}" in postcards and narratives with no AI call.
7. Event chains: the chain length obeys min(3·yrs, yrs+2), with ≤3 events per year. The year picker in BcEventForm only offers open years. Add and remove work.
8. Likelihood × impact: the plot places the numbered dots and Top priorities lists the top 3 by L×I.
9. "Decide responses" lands on /app/responses, which shows the same events and stances it would have before.
10. /app/canvas, /app/storyline and /app/narrative redirect. The SCENARIOS nav shows only Futures and Event chains.
11. RLS: a user from another project gets zero rows from every new table.
```
