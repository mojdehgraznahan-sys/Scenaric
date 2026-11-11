# Claude Code: Strategy page — self-contained build prompts

These prompts build the Strategy page. Paste one prompt per message, in order.

**Page layout:** a header card (target future picker, route health, Executive briefing button) that stays on every tab, then three tabs:
- **Decisions** — recommended actions from Monitoring + proposed strategy revision. Count badge = pending actions + 1 if a revision is proposed. Default tab.
- **Plan** — levers toward the target, initiatives, route of moves. Count badge = moves on the route.
- **Wind tunnel** — every option tested in all four futures. Count badge = options.

## Before you start

1. Copy **`Strategy Standalone.html`** into the repo at `design/strategy/Strategy Standalone.html` and commit it. It is one file with the final UI and demo data. Open it in a browser to see exactly what to build.
2. Claude Code **ports** the UI and does not redesign it. Its job:
   - copy the component code as-is (the UI block)
   - build the tables and RPCs
   - swap the in-memory `api` object (HOST block) for Supabase, keeping the same seven functions

**Rules that hold everywhere**
- **Likelihood lives on events only.** Scenarios get *momentum* (relative evidence: Σ Δlikelihood × impact over linked events), never a probability. No % on any scenario, anywhere.
- **The target is a choice, not a score.** Changing it never changes momentum, the wind tunnel, or any event.
- **Every move is linked** to an option, an event it pushes, a signpost that triggers it, or an initiative. No orphan moves.
- **Every AI output cites evidence** (event, signal, or KB source) and is scored against all four scenarios.
- **Ours ≠ evidence.** Milestones from our own initiatives never feed momentum or route health.

---

## Prompt 1 — Orient (read-only, no changes)

```
Open design/strategy/Strategy Standalone.html and read it end to end. It is the complete, final UI for the Strategy page:
- SEED is demo data in the exact shapes the UI expects
- MODEL (stModel, stLane) is pure derived logic: momentum, levers, health, lane rule
- UI (StrategyPage and St* helpers) is the component code
- HOST is an in-memory `api` with seven functions, each with a BACKEND comment

Then inspect this repo and report back, making no changes:
1. The current Strategy page component and route, and what it reads/writes today.
2. Does the project have scenarios (id, name, color, tagline) and their link to events (which events support which scenario)? Quote the table and columns.
3. Is event likelihood stored over time (one level per scan, 0–4)? If Monitoring already writes a history table, name it. If likelihood is only a current value, say so.
4. Do signposts, Monitoring action cards / recommendations, or strategy options (wind-tunnel rows) exist yet? Table names and columns.
5. Where does each event get its "lever" (shape / influence / watch) and impact? If nowhere, say so.
6. The RLS membership predicate on `scenarios` (quote it).
7. The re-axis flow entry point in the Matrix (route or function), so "Rebuild scenarios" can open it.
8. Any existing Edge Function that calls the LLM, and how it grounds and cites.
```

---

## Prompt 2 — Schema

```
Write ONE new migration. Do not edit existing migrations. Where Prompt 1 found an existing table holding the same data, EXTEND it instead of creating a duplicate, and tell me which ones you reused.

strategy_settings (one row per project):
- project_id uuid primary key references projects(id) on delete cascade
- target_scenario_id uuid null references scenarios(id) on delete set null
- updated_by uuid, updated_at timestamptz default now()
- trigger: target scenario must belong to the same project

event_tracking (only if Prompt 1 found no equivalent):
- project_id, event_id references events(id) on delete cascade, primary key (project_id, event_id)
- lever text not null check in ('shape','influence','watch')
- impact smallint not null check between 1 and 5
- phase smallint null check between 0 and 4

event_likelihood_snapshots (only if Monitoring doesn't already write one):
- project_id, event_id, scanned_at timestamptz not null, level smallint not null check between 0 and 4
- source text null, cite text null   — the "what changed" line shown in the briefing
- primary key (project_id, event_id, scanned_at)

scenario_event_links (only if no equivalent): project_id, scenario_id, event_id, primary key (scenario_id, event_id)

signposts: id uuid pk, project_id, scenario_id, name text, state text check in ('not yet','approaching','hit'), hit_at timestamptz null

strategy_options (wind-tunnel rows): id uuid pk, project_id, name text, notes text, sort smallint
strategy_option_fit: option_id references strategy_options on delete cascade, scenario_id, works boolean not null, primary key (option_id, scenario_id)

action_cards (written by Monitoring, acted on in Strategy):
- id uuid pk, project_id, raised_at timestamptz default now()
- urgency text check in ('Urgent','High','Medium'), audience text check in ('CEO','CSO')
- scenario_id uuid null, trigger text not null, title text not null, body text not null
- evidence_event_id uuid null, evidence_discovery_id uuid null
- effect_move_id uuid null references route_moves(id) on delete set null
- effect_status text null check in ('active','planned','held','armed','paused')
- effect_navigate text null
- status text not null default 'pending' check in ('pending','accepted','deferred','dismissed')
- acted_by uuid null, acted_at timestamptz null

initiatives:
- id uuid pk, project_id, kind text check in ('shape','influence','research','hedge')
- title, why, question null, informs null, force_label, pole_label, owner, cost, time_label, early_sign, stop_if
- wind jsonb not null  — {scenario_id: 'helps'|'neutral'|'hurts'} for EVERY project scenario (check via trigger)
- evidence jsonb not null — [{source, cite}], at least one
- status text null check in ('approved','dismissed')
- created_by text check in ('ai','user'), created_at
initiative_targets: initiative_id, event_id null, title text null, control text check in ('shape','influence','watch'); one of event_id/title required

route_moves:
- id uuid pk, project_id, scenario_id not null
- lane text check in ('noregret','shaping','hedge'), when_label text check in ('Now','2027','2028','2029–30')  — store as a horizon bucket; make the four labels a project setting if horizons vary
- title text not null
- link_kind text check in ('option','event','signpost','initiative'), link_ref uuid not null
- push boolean default false
- status text not null check in ('active','planned','held','armed','paused')
- prev_status text null   — set when an action card changes the status, so Undo can restore it
- initiative_id uuid null references initiatives(id) on delete cascade, unique (scenario_id, initiative_id)
- draft boolean default false  — AI-drafted, not yet reviewed
- check: initiative_id is not null when link_kind = 'initiative'

strategy_revisions: id, project_id, since date, items jsonb [{kind, text}], status text check in ('proposed','applied','dismissed'), created_at

briefings_sent: id, project_id, audience text check in ('CEO','CSO'), sent_at, sent_by, payload jsonb

RLS: enable on every new table. For select/insert/update/delete mirror EXACTLY the predicate on `scenarios`. Never `using (true)`.
Seed nothing in the migration. Paste relrowsecurity for each table and the policy list when done.
```

---

## Prompt 3 — Server rules as RPCs

```
All writes from the Strategy page go through these functions (security invoker, so RLS applies). The page never updates tables directly.

set_target(p_project uuid, p_scenario uuid) → upsert strategy_settings. Reject if the scenario isn't in the project.

act_on_action(p_action uuid, p_status text) → returns the updated action_cards row.
- Sets status, acted_by = auth.uid(), acted_at = now().
- If effect_move_id is set:
  - p_status = 'accepted': route_moves.prev_status = status, status = effect_status
  - p_status = 'pending' and prev_status is not null: status = prev_status, prev_status = null
  - 'deferred' / 'dismissed': no move change
- Must match HOST.actOnAction in the standalone exactly. One transaction.

set_initiative_status(p_initiative uuid, p_status text null, p_scenario uuid) → returns the initiative.
- Sets initiatives.status.
- 'approved': upsert one route_moves row: scenario_id = p_scenario, lane by the stLane rule
  (kind 'hedge' → 'hedge'; wind 'helps' in every scenario → 'noregret'; else 'shaping'),
  when_label 'Now', status 'active', link_kind 'initiative', link_ref = initiative id, initiative_id = initiative id.
- null or 'dismissed': delete that initiative's route_moves rows.

set_revision_status(p_revision uuid, p_status text) → 'applied' or 'dismissed'. 'applied' records the change only; it does not rewrite moves automatically in this version (log a TODO and tell me).

Read model — create view strategy_page_v (or one RPC get_strategy_page(p_project)) that returns, in the SEED shapes:
- scenarios, target, levels, whens
- tracked: events linked to any scenario, with hist = the last 7 snapshot levels (oldest first, pad with the earliest known level), supports = scenario ids, lever, impact, change = latest snapshot whose level differs from the previous one {date, source, cite} or null
- signposts, inbox (Monitoring discoveries not yet in the project, if that table exists; else []), actions, moves, initiatives (with targets[] and evidence[]), revision (latest), options (robustIn = scenario ids where works = true)

Momentum, levers and health are NOT stored. They are derived client-side by stModel. If anything server-side needs them (the briefing email), port stModel to a shared TS module and use it in both places. Add a unit test proving the TS port and stModel give identical output on SEED.
```

---

## Prompt 4 — Port the UI as-is

```
Port the UI block of design/strategy/Strategy Standalone.html into the app:
- Copy MODEL and UI verbatim into src/features/strategy/ (split into files if you like: model.ts, StrategyPage.tsx, Initiatives.tsx, ActionCard.tsx, Briefing.tsx). Convert to TS types only; do not change markup, styles, copy, or logic.
- Keep the scoped .st-root CSS (buttons, card, badge) or map it 1:1 onto the app's existing classes if they render identically. Do not restyle.
- Replace StIcons with the app's icon set only if the glyphs match.
- Mount <StrategyPage data={...} api={...} navigate={...}/> on the existing Strategy route, replacing the old page.
- The page has three tabs under the header card: Decisions (actions + proposed revision), Plan (levers, initiatives, route), Wind tunnel. The header (target picker + route health) stays visible on every tab. Sync the active tab to the URL (?tab=decisions|plan|wind) so back/forward and deep links work; default to decisions. Accepted action cards with effect_move_id may deep-link to ?tab=plan.

Build the real `api` with the SAME seven functions and signatures as HOST:
- setTarget(scId) → rpc set_target
- actOnAction(id, status) → rpc act_on_action
- setInitiativeStatus(id, status) → rpc set_initiative_status with p_scenario = current target
- suggestInitiatives(scId) → Edge Function suggest-initiatives (Prompt 5); resolves to the number added
- draftRoute(scId) → Edge Function draft-route (Prompt 5)
- setRevisionStatus(status) → rpc set_revision_status on the latest revision
- sendBriefing(audience) → Edge Function send-briefing (Prompt 5)

Data loading: one query to get_strategy_page; after every api call, refetch (or apply the returned row optimistically and reconcile). The page must show identical results to the standalone when the DB holds the SEED data.
navigate: "Rebuild scenarios" goes to the existing re-axis flow from Prompt 1 (item 7). Accepted action cards with effect_navigate route there.

Delete the old Strategy page code and any components only it used. List what you removed.
```

---

## Prompt 5 — AI Edge Functions

```
Create three Edge Functions. Use the project's existing LLM client and grounding pattern from Prompt 1 (item 8). Each validates project membership first.

suggest-initiatives { project_id, scenario_id }
- Input context: target scenario + its supporting events (with lever, current level, change), blockers, existing initiatives (to avoid duplicates), KB snippets for evidence.
- Output 1–3 initiatives in the exact initiatives + initiative_targets shape. Hard requirements, reject and retry once otherwise:
  - kind matches the lever of its main target (shape→shape, influence→influence, watch→research or hedge)
  - wind covers every project scenario
  - evidence has ≥1 {source, cite} where cite is a verbatim span from the supplied context
  - research initiatives include question and informs
  - early_sign and stop_if are concrete and checkable
- Insert with created_by 'ai', status null. Return { added: n }.

draft-route { project_id, scenario_id }
- Only when the scenario has zero route_moves. Draft no-regret (options with works=true in ≥3 scenarios), shaping (push events with lever shape/influence), hedge (tied to signposts of rival scenarios) moves.
- Every move needs a valid link_kind/link_ref. Insert with draft = true.
- The UI shows draft moves like any other for now; add a "Draft" badge only if I ask.

send-briefing { project_id, audience }
- Build the same content as StBriefing using the shared stModel port from Prompt 3. CEO: top 3 movers, CEO-audience pending actions. CSO: top 6 movers, all pending actions, frame health, pending revision.
- Never state a probability for a scenario. Footer line about momentum is mandatory.
- Email to project members with that role (use existing mailer), insert into briefings_sent.
- Schedule: Mondays 07:00 project timezone, and immediately when a signpost changes to 'hit'.
```

---

## Prompt 6 — Wire Monitoring → Strategy

```
Monitoring creates the action cards Strategy acts on. In the daily scan job (find it; Prompt 1 may have named it):
After writing event_likelihood_snapshots, emit action_cards when a threshold is crossed. Each card names its trigger:
- "Target catalyst weakening": an event supporting the target dropped a level and impact ≥ 4
- "Blocker rising": an event NOT supporting the target rose to ≥ High
- "Influenceable event gaining": a supporting event with lever influence/shape rose a level
- "Event passed threshold": a supporting event reached High or Occurred
- "Frame check": ≥ 2 of the last 4 discoveries fit no existing force
Set effect_move_id/effect_status when a route move is tied (link_ref) to that event or its signpost:
weakening → 'paused', blocker rising → 'armed' (hedge), gaining → 'active'. Frame check → effect_navigate '/app/signals'.
De-duplicate: never create a second pending card for the same (trigger, event).

Initiative milestones ("Ours"): when Monitoring records progress on an approved initiative, tag it source_kind = 'ours' and EXCLUDE it from event_likelihood_snapshots and every momentum/health input. Add a test for that exclusion.
```

---

## Prompt 7 — Verify

```
Load SEED from design/strategy/Strategy Standalone.html into a test project (write a one-off seed script; don't commit data). Then check, and paste results:
1. Strategy page and standalone side by side: identical route health ("At risk" for Pacific Connector), momentum labels, lever columns, wind-tunnel verdicts.
2. Accept "Pause the Singapore single-HQ consolidation" → m5 shows Paused. Undo → back to Planned. Reload: state persists.
3. Add "Graduate AI fellowship" to route → appears as No-regret · Now with the Initiative tag. Undo removes it.
4. Switch target to Walled Gardens → route shows empty state with Draft route; momentum and wind tunnel unchanged.
5. Suggest more adds the Vietnam decree read-out; second click shows "No more for now".
6. Briefing CEO vs CSO content differs as specified; Send now writes briefings_sent.
7. RLS: a user from another project gets zero rows from every new table and every RPC errors.
8. grep the codebase: no scenario probability or % rendered anywhere on Strategy or in the briefing email.
9. Tabs: header stays visible on all three; ?tab=plan deep-links; browser back returns to the previous tab; badge counts update after accepting an action or approving an initiative.
```
