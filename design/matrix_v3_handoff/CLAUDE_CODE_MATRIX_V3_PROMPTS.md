# Claude Code: Matrix v3, "Choices at stake" questions

Paste one prompt per message, in order. These prompts update the Matrix page that was built from the Matrix v2 prompts (event-based placement: `matrix_placements`, `place_force`, `scenario_axes`, `axis_headlines`). Everything not mentioned here stays as it is. Prompt 1 checks that v2 is in place.

**Why**
- The old impact question, "would your decision change?", assumed users already knew their decision. Most don't; that's why they came to the app.
- **The fix:** the app drafts the strategic choices ahead of them from the focal question and the Knowledge Base. For each force, the user ticks the choices it would change.
- **The payoff:** the ticked choices become the decision list in Responses, so users never start from a blank page.

**The two new questions**

| # | Question | Answer | Maps to |
|---|---|---|---|
| 1 Impact | "If this swung hard either way, which of these choices would you make differently?" | Multi-select of project choices, or "None of these". The user can add a choice inline. | 0 ticked → y 76 · 1 → 40 · 2 → 30 · 3 → 20 · 4+ → 12 |
| 2 Uncertainty | "If you had to bet today, which front page is more likely over the next {horizon}?" Shows one headline per pole. | 5 steps: ← Sure · ← Lean · Coin toss · Lean → · Sure → (bet 1–5) | 1 or 5 → x 16 (settled) · 2 or 4 → x 60 · 3 → x 86 |

- **Quadrants:** the rules are unchanged (y < 50 = high impact, x > 50 = uncertain).
- **Legacy fields:** `impact_answer` and `plausible` are still written so older readers keep working:
  - `impact_answer`: 0 → "no", 1–2 → "somewhat", 3+ → "completely"
  - `plausible`: bet 1 → "a", bet 5 → "b", anything else → "both"
- **Source of truth:** the helpers in the standalone (`mxImpactY`, `MX_BET_X`, `mxImpactAnsFrom`, `mxPlausibleFromBet`, `mxBetFrom`, `mxCnt`) implement these mappings exactly. If this table and the code ever disagree, the code wins.

**Three placement states the UI shows (all must survive the port)**

| State | Data | What the user sees |
|---|---|---|
| Star rating | `confirmed = false` | Dashed dot; amber note "This was placed with a star rating. Answer the two questions below to place it properly." |
| Old v2 question | `confirmed = true`, `choice_ids` null | Amber note "Placed earlier with the old "would your decision change?" question…"; bet pre-filled from `plausible` |
| v3 | `confirmed = true`, `choice_ids` set | Solid dot, verdict box |

## Before you start

1. Copy **`Matrix Standalone v3.html`** into the repo at `design/matrix/` and commit it. Open it in a browser to try it out (it needs internet for React/Babel from unpkg).
2. **Port the UI as it is. Don't redesign it.** Compared with v2, the standalone changes:
   - `MXAssess` (rewritten)
   - new helpers: `mxPlace2`, `mxImpactY`, `MX_BET_X`, `mxBetFrom`, `mxPlausibleFromBet`, `mxImpactAnsFrom`, `mxCnt`
   - the new component `MXStakes`
   - the `MXPlot` axis labels
   - `MatrixV2`: a new `choices` prop, new header copy, "YOUR QUESTION" banner, `MXStakes` under the queue
   - `SEED.choices`, the `api.setChoices` stub, and placements with `choiceIds` and `bet`
3. Only the HOST block gets replaced.

---

## Prompt 1 — Orient (read-only)

```
Read design/matrix/Matrix Standalone v3.html end to end. Diff it against the current Matrix implementation (built from Matrix Standalone v2). Report back, making no changes:
1. Where MXAssess, MXPlot, MatrixV2 and the matrix api live in the repo.
2. The matrix_placements table and the place_force function: quote their columns, constraints and body. If either is missing, STOP and say so — the Matrix v2 build must be applied first.
3. Every place that reads impact_answer or plausible (Matrix, Futures, Responses, Strategy, exports, AI prompts).
4. Whether anything like "strategic choices", "decisions" or "options" is already stored per project (Responses may have one). Quote it if so.
5. The Edge Function or prompt that turns the focal question into the project setup, if there is one.
```

---

## Prompt 2 — Schema

```
Write ONE new migration. Do not edit existing migrations.

strategic_choices (new; if Prompt 1 found an existing per-project decisions table, extend that instead and tell me):
- id uuid pk default gen_random_uuid()
- project_id uuid not null references projects(id) on delete cascade
- title text not null check (char_length(title) between 3 and 80)
- detail text null check (char_length(detail) <= 120)
- position smallint not null default 0
- source text not null default 'ai' check (source in ('ai','user'))
- archived_at timestamptz null      — never hard-delete: placements reference ids
- created_at, updated_at
- index (project_id, position)

matrix_placements (extend):
- add choice_ids uuid[] null        — null = not answered with v3 yet; '{}' = changes none
- add bet smallint null check (bet between 1 and 5)
- trigger: every id in choice_ids must belong to the same project_id and must not be archived. Reject otherwise.
- impact_answer and plausible stay.

place_force: add an overload place_force_v3(p_project uuid, p_signal uuid, p_choice_ids uuid[], p_bet smallint, p_event_ids uuid[]) returns matrix_placements, security invoker. It derives everything server-side so the client can't save inconsistent coordinates:
- n = cardinality(p_choice_ids); y = 76 if n=0, 40 if 1, 30 if 2, 20 if 3, else 12
- x = 16 if bet in (1,5), 60 if bet in (2,4), 86 if bet = 3
- impact_answer = 'no' if n=0, 'somewhat' if n<=2, else 'completely'
- plausible = 'a' if bet=1, 'b' if bet=5, else 'both'
- upsert with confirmed=true, assessed_by=auth.uid(), assessed_at=now(), assessed_event_ids
Keep the same rejection rules as place_force. Keep the old place_force working.
Update the matrix_placements_v view to include choice_ids and bet.

RLS on strategic_choices: mirror exactly the predicate on matrix_placements. Never `using (true)`.
Paste relrowsecurity and the policy list when done.
```

---

## Prompt 3 — Draft the choices (Edge Function)

```
Create Edge Function draft-choices. Input { project_id }. Read the project's focal question, horizon, company/industry profile and the top 20 Knowledge Base chunks.

Prompt the model:
"You help a leadership team that knows its question but not yet its decisions. Question: {focal}. Company: {profile}. Horizon: {horizon}.
List the 6 strategic choices this team will have to make to answer the question. Each is a fork with 2–3 real options, not a goal.
Cover different kinds: where to play, how to enter (build/buy/partner), what to offer, who to serve, pace and size of commitment, operations/supply.
Return ONLY JSON: [{\"title\": \"≤ 6 words, starts with Which/How/What/Who/Where/Whether\", \"detail\": \"the options, e.g. Indonesia, Vietnam or Thailand\"}]"

- Validate the response: exactly 6 items, no duplicates, title ≤ 80 chars, detail ≤ 120. Retry once on a failure.
- Insert with source 'ai' and positions 0–5. Never overwrite user-added or edited rows. If the project already has active choices, return them without calling the model.
- Make it idempotent under concurrency (advisory lock or unique guard on project_id) so two tabs opening at once don't create 12 choices.
- Call it automatically the first time the Matrix page opens for a project with no choices, and also after onboarding finishes. While it runs, Question 1 shows 6 skeleton chips.
```

---

## Prompt 4 — Port the UI

```
Port from design/matrix/Matrix Standalone v3.html exactly:
- MXAssess (replace the old one entirely) and the helpers mxPlace2, mxImpactY, MX_BET_X, mxBetFrom, mxPlausibleFromBet, mxImpactAnsFrom, mxCnt.
- MXStakes (new), rendered under MXQueue in the right column.
- MXPlot axis labels: "CHOICES IT WOULD CHANGE →" (vertical), "YOU'D BET ON ONE OUTCOME" / "UNCERTAINTY OVER {HORIZON} →" / "COIN TOSS" (horizontal).
- MatrixV2: new prop choices; the new header sentence; the focal banner label "YOUR QUESTION".
- Keep every inline style, the copy and the behaviour:
  - chips toggle; "None of these" sets an empty list
  - "+ Add a choice" adds the choice inline, ticks it, saves it with source 'user'; Enter submits, Esc cancels
  - the bet is a 5-step MXSeg with the two pole headline cards above it, and each card cycles through "Another (n)"; a pole with no events shows the "No event yet…" placeholder and the "Add events in Signals Library →" link
  - the verdict only appears once both questions are answered
  - star-rating placements (confirmed=false) keep the dashed dot and show "This was placed with a star rating. Answer the two questions below to place it properly."
  - legacy v2 placements (confirmed but choice_ids null) show the amber "Placed earlier with the old question…" note and the old bet pre-filled from plausible
- Keep mxPlace and the old fields: other pages may still import them.
- Do NOT port the HOST block. Temporarily wire the in-memory api from HOST and confirm the page matches the standalone side by side before touching the backend.
```

---

## Prompt 5 — Wire data (replace HOST)

```
In the matrix data hook:
- choices = active strategic_choices for the project ordered by position → { id, title, detail }.
- api.setChoices(list): diff against the server. Insert new ones (source 'user'), update edited titles, archive the removed ones (set archived_at). Optimistic, with rollback on error.
- api.setPlacement: call rpc place_force_v3 with choiceIds, bet and the ids of the headline events currently shown. The server derives impact_answer, plausible, x and y (Prompt 2). Return the saved row and reconcile the dot position from it.
- placements map choice_ids → choiceIds, bet → bet.
- Archived choices still render in MXStakes for forces that reference them, greyed out with "(removed)". They can't be ticked.
- Add strategic_choices to the existing realtime subscription.
```

---

## Prompt 6 — Feed the rest of the app

```
1. Responses page: seed its decision list from strategic_choices. Order by how many confirmed placements include each choice (most exposed first). Show the forces as chips beside each decision. Don't create duplicates if Responses already has its own list: link by choice id.
2. Futures and Storyline AI prompts (generate-futures, generate-chain): add "Strategic choices at stake: {titles with details}". Ask each future's "What it means for us" to say how each of the top 3 choices plays out in that world.
3. Axis suggestion: when two critical forces tie, prefer the pair whose choiceIds overlap least (they cover more of the decision space).
4. Exports and reports: replace "Impact on your decision: Completely" with "Changes 3 of 6 choices: …".
```

---

## Prompt 7 — Migrate existing projects

```
A one-off script (dry-run by default, with a --apply flag):
- For every project with matrix placements but no strategic_choices, call draft-choices.
- Leave existing placements untouched: choice_ids stays null, so the UI shows the legacy note and the user re-answers Question 1. Pre-fill bet from plausible (a → 1, b → 5, both → 3) so Question 2 is already answered.
- Report: projects processed, choices created, placements flagged for re-answer.
```

---

## Prompt 8 — QA checklist

```
Report pass or fail for each item, with evidence:
1. A new project opens the Matrix to 6 AI-drafted choices. Reloading (or opening in two tabs at once) doesn't redraft or duplicate them.
2. Ticking 0 / 1 / 2 / 3 / 4+ choices places the dot at y 76 / 40 / 30 / 20 / 12. Bet 1 or 5 → x 16, 2 or 4 → x 60, 3 → x 86.
3. Quadrant verdicts match the standalone text exactly, including "1 of your choices" vs "N of your choices".
4. "None of these" + Coin toss → Monitor. "None of these" + Sure → Background, and the verdict names the pole.
5. "+ Add a choice" saves a 'user' row, ticks it on the current force, and makes it available on every other force.
6. MXStakes lists each choice with its forces, most exposed first; clicking a force chip selects it. "Prepare responses →" goes to /app/responses.
7. Star-rating placement: dashed dot + star-rating note. Legacy v2 placement: the amber "Placed earlier…" note shows and the bet is pre-filled; saving writes choice_ids and the note disappears.
8. The server rejects choice_ids from another project or archived, and a bet outside 1–5. A direct client write of x/y with confirmed=true fails.
9. RLS: a user from another project gets zero strategic_choices rows.
10. Responses lists the decisions seeded from the choices, with force chips.
11. Parity: screenshot the app and the standalone side by side at 1440px; layout, copy and colours match.
```

---

### Hold the implementer to

- **Port, don't redesign.** The standalone is the spec for UI and copy.
- **Coordinates are computed on the server**, never written from the client.
- **Choices are never hard-deleted**: placements reference them.
- **No world is more likely than another.** The bet is about one force, not about scenarios.
