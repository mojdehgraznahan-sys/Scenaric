// Writes the sample project (kettlebrook.ts) into a workspace with fresh ids, every table in
// dependency order. Used for both the shared read-only sample (Admin › refresh) and each
// person's editable copy ("Make my own copy"), so a copy always matches the sample exactly.
// Server-only: takes the service-role client, because the shared sample lives in a workspace no
// user belongs to.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { SAMPLE, type SampleScenarioKey } from "./kettlebrook";

type Admin = SupabaseClient<Database>;

const uuid = () => crypto.randomUUID();
const weeksAgo = (now: Date, w: number) => new Date(now.getTime() - w * 7 * 86_400_000).toISOString();
const dateOnly = (iso: string) => iso.slice(0, 10);

async function insert<T extends keyof Database["public"]["Tables"]>(db: Admin, table: T, rows: Database["public"]["Tables"][T]["Insert"][]) {
  if (rows.length === 0) return;
  // The generic table name loses the row type in supabase-js; the rows are typed above.
  const { error } = await db.from(table).insert(rows as never);
  if (error) throw new Error(`[sample] couldn't write ${String(table)}: ${error.message}`);
}

/**
 * Creates the sample project in `orgId` and returns its id. If any step fails, the half-written
 * project is deleted again (everything cascades from it), so a failure never leaves a broken
 * sample that every user could open.
 */
export async function seedSampleProject(db: Admin, opts: { orgId: string; name: string; createdBy: string | null; now?: Date }): Promise<string> {
  const projectId = crypto.randomUUID();
  try {
    await writeSample(db, projectId, opts);
    return projectId;
  } catch (err) {
    await db.from("projects").delete().eq("id", projectId);
    throw err;
  }
}

async function writeSample(db: Admin, projectId: string, opts: { orgId: string; name: string; createdBy: string | null; now?: Date }): Promise<void> {
  const now = opts.now ?? new Date();
  const S = SAMPLE;
  const startYear = now.getFullYear();
  const targetYear = startYear + S.project.targetOffset;
  const pid = { project_id: projectId };

  // ── Project, settings (every scheduled job off), answers, story ──
  await insert(db, "projects", [
    {
      id: projectId,
      org_id: opts.orgId,
      name: opts.name,
      company: S.project.company,
      industry: S.project.industry,
      horizon: S.project.horizon,
      focal_question: S.project.focal,
      summary: S.project.summary,
      created_by: opts.createdBy,
      created_at: weeksAgo(now, 16),
    },
  ]);
  await insert(db, "project_ai_settings", [{ ...pid }]);
  const a = S.answers;
  await insert(db, "onboarding_answers", [
    {
      ...pid,
      company_name: S.project.company,
      keeps_awake: a.awake,
      decision_5to10yr: a.decision,
      owner_and_deadline: a.owner,
      uncertain_most: a.uncert,
      oracle_q1: a.o1,
      need_to_know: a.know,
      inevitable: a.given,
      dependencies: a.actors,
      best_case_and_path: a.good,
      worst_case_and_pivots: a.bad,
      completed_at: weeksAgo(now, 15),
    },
  ]);
  await insert(db, "project_narratives", [
    { ...pid, ...S.story, hope: S.story.hope.replace("{Y}", String(targetYear)), focal: S.project.focal, edited: true, source: "ai" },
  ]);

  // ── Knowledge Base ──
  const sourceId: Record<string, string> = {};
  await insert(
    db,
    "sources",
    S.sources.map((s) => {
      sourceId[s.key] = uuid();
      return { id: sourceId[s.key], ...pid, name: s.name, type: s.type, status: "complete", created_at: weeksAgo(now, 15) };
    })
  );
  await insert(
    db,
    "insights",
    S.insights.map((i) => ({ ...pid, source_id: sourceId[i.source], text: i.text, category: i.category, confidence: "medium" as const, source_type: "Docs" as const, created_at: weeksAgo(now, 15) }))
  );

  // ── Forces and Matrix ──
  const forceId: Record<string, string> = {};
  await insert(
    db,
    "signals",
    S.forces.map((f) => {
      forceId[f.key] = uuid();
      return {
        id: forceId[f.key],
        ...pid,
        category: f.category,
        source: "Sample: Kettlebrook sourcing team",
        title: f.title,
        pole_a: f.a,
        pole_b: f.b,
        body: f.body,
        impact: f.impact,
        uncertainty: f.uncertainty,
        origin: "user",
        created_at: weeksAgo(now, 15),
      };
    })
  );
  // A dragged placement must agree with its answers (enforce_matrix_placement_mapping, 0068):
  // the impact answer follows the height, and anything right of centre could go either way.
  await insert(
    db,
    "matrix_placements",
    S.placements.map((p) => ({
      ...pid,
      signal_id: forceId[p.force],
      x: p.x,
      y: p.y,
      confirmed: true,
      impact_answer: p.y < 30 ? ("completely" as const) : p.y < 50 ? ("somewhat" as const) : ("no" as const),
      plausible: p.x > 50 ? ("both" as const) : "plausible" in p ? p.plausible : null,
      placed_by: "drag" as const,
    }))
  );
  const axesId = uuid();
  await insert(db, "axes", [
    {
      id: axesId,
      ...pid,
      x_signal_id: forceId[S.axes.x],
      y_signal_id: forceId[S.axes.y],
      x_label: S.axes.xLabel,
      y_label: S.axes.yLabel,
      independence_state: "independent",
      is_active: true,
      created_at: weeksAgo(now, 14),
    },
  ]);
  await insert(
    db,
    "strategic_choices",
    S.choices.map((c, i) => ({ ...pid, title: c.title, detail: c.detail, position: i, source: "ai" }))
  );

  // ── Futures ──
  const scenarioId = {} as Record<SampleScenarioKey, string>;
  await insert(
    db,
    "scenarios",
    S.futures.map((f) => {
      scenarioId[f.key] = uuid();
      return { id: scenarioId[f.key], ...pid, axes_id: axesId, quadrant: f.quadrant, name: f.name, tagline: f.tagline, summary: f.postcard.story, color: f.color, plausible: true, created_at: weeksAgo(now, 14) };
    })
  );
  await insert(
    db,
    "scenario_postcards",
    S.futures.map((f) => ({ ...pid, scenario_id: scenarioId[f.key], ...f.postcard, updated_by: "ai" as const }))
  );
  await insert(
    db,
    "scenario_narratives",
    S.futures.map((f) => ({
      ...pid,
      scenario_id: scenarioId[f.key],
      story: f.narrative.story,
      life: f.narrative.life,
      us_up: f.narrative.usUp,
      us_down: f.narrative.usDown,
      postcard_headline: f.postcard.headline,
      updated_by: "ai" as const,
    }))
  );
  await insert(
    db,
    "scenario_ratings",
    S.futures.map((f) => ({ ...pid, scenario_id: scenarioId[f.key], desirability: f.rating, rated_at: weeksAgo(now, 13) }))
  );
  await insert(db, "futures_state", [{ ...pid, target_year: targetYear, generated_at: weeksAgo(now, 14), chain_scenario_id: scenarioId.oh }]);

  // ── Storyline chains (start_year this year, so the Storyline page opens on them) ──
  for (const f of S.futures) {
    const steps = S.chains[f.key];
    const ids = steps.map(() => uuid());
    await insert(
      db,
      "chain_events",
      steps.map((c, i) => ({
        id: ids[i],
        ...pid,
        scenario_id: scenarioId[f.key],
        start_year: startYear,
        target_year: targetYear,
        // A chain step falls after this year and no later than the target (0052).
        year: Math.min(targetYear, startYear + Math.max(1, c.year)),
        sort: i,
        title: c.title,
        why: c.why,
        forces: c.forces,
        indicator: c.indicator,
        threshold: c.threshold,
        influence: c.influence,
        likelihood: c.likelihood,
        impact: c.impact,
        created_by: "ai" as const,
      }))
    );
    await insert(
      db,
      "chain_event_links",
      ids.slice(1).map((to, i) => ({ ...pid, from_event_id: ids[i], to_event_id: to }))
    );
  }

  // ── Events, their forces, the futures they support, and their evidence history ──
  const eventId: Record<string, string> = {};
  await insert(
    db,
    "events",
    S.events.map((e) => {
      eventId[e.key] = uuid();
      const force = e.force ? S.forces.find((f) => f.key === e.force) : null;
      return {
        id: eventId[e.key],
        ...pid,
        title: e.title,
        description: e.desc,
        status: e.status,
        category: e.category ?? force?.category ?? null,
        is_wildcard: !!e.wildcard,
        likelihood: e.likelihood,
        impact: e.impact,
        occurred_on: e.occurredWeeksAgo != null ? dateOnly(weeksAgo(now, e.occurredWeeksAgo)) : null,
        window_label: e.status === "possible" ? `${startYear + 1}–${startYear + 3}` : null,
        source: "Sample: illustrative evidence",
        created_via: "manual" as const,
        created_at: weeksAgo(now, 14),
      };
    })
  );
  await insert(
    db,
    "event_signal_links",
    S.events.filter((e) => e.force).map((e) => ({ ...pid, event_id: eventId[e.key], signal_id: forceId[e.force!], side: e.side ?? "b" }))
  );
  await insert(
    db,
    "event_scenario_links",
    S.events.flatMap((e) => (e.supports ?? []).map((k) => ({ ...pid, event_id: eventId[e.key], scenario_id: scenarioId[k], phase: e.phase ?? ("precursors" as const) })))
  );
  await insert(
    db,
    "event_likelihood_history",
    S.events.flatMap((e) =>
      (e.history ?? []).map((h, i) =>
        i === 0
          ? // The starting estimate: a seed row, which the app never counts as evidence.
            { ...pid, event_id: eventId[e.key], level: h[1], changed_by: "user" as const, cite: "Seeded from the event's existing likelihood.", observed_at: weeksAgo(now, h[0]) }
          : { ...pid, event_id: eventId[e.key], level: h[1], changed_by: "scan" as const, cite: h[2] ?? null, source_title: h[3] ?? null, source_name: h[3] ?? null, observed_at: weeksAgo(now, h[0]) }
      )
    )
  );
  await insert(
    db,
    "event_levers",
    S.levers.map((l) => ({ ...pid, event_id: eventId[l.event], lever: l.lever }))
  );
  // The weekly news scan has been running (so "Not checked yet" doesn't show).
  await insert(
    db,
    "scan_runs",
    [10, 6, 2].map((w) => ({ ...pid, ran_at: weeksAgo(now, w), sources_scanned: 12, changes: w === 2 ? 2 : 1, cards_created: w === 2 ? 2 : 0 }))
  );

  // ── Strategy ──
  const optionId: Record<string, string> = {};
  await insert(
    db,
    "strategic_options",
    S.options.map((o) => {
      optionId[o.key] = uuid();
      return { id: optionId[o.key], ...pid, name: o.name, notes: o.notes, risk: o.risk, cost: o.cost, is_primary: o.primary, created_via: "ai" };
    })
  );
  await insert(
    db,
    "strategy_scenario_scores",
    S.options.flatMap((o) =>
      (Object.keys(o.robust) as SampleScenarioKey[]).map((k) => ({ ...pid, strategy_id: optionId[o.key], scenario_id: scenarioId[k], robust: o.robust[k], rationale: o.why[k] }))
    )
  );
  await insert(
    db,
    "route_moves",
    S.route.map((m) => ({
      ...pid,
      scenario_id: scenarioId.oh,
      lane: m.lane,
      horizon: m.horizon,
      title: m.title,
      link_kind: m.link.kind,
      link_id: m.link.kind === "option" ? optionId[m.link.key] : eventId[m.link.key],
    }))
  );
  const byScenario = (w: Record<string, "helps" | "neutral" | "hurts">) =>
    Object.fromEntries(Object.entries(w).map(([k, v]) => [scenarioId[k as SampleScenarioKey], v])) as Record<string, "helps" | "neutral" | "hurts">;
  for (const it of S.initiatives) {
    const id = uuid();
    await insert(db, "initiatives", [
      {
        id,
        ...pid,
        kind: it.kind,
        title: it.title,
        why: it.why,
        early_sign: it.early_sign,
        stop_if: it.stop_if,
        owner: it.owner,
        cost: it.cost,
        time_label: it.time_label,
        wind: byScenario(it.wind),
        evidence: it.evidence,
        created_by: "ai",
        status: "approved",
      },
    ]);
    await insert(db, "initiative_targets", [{ ...pid, initiative_id: id, control: it.target.control, event_id: eventId[it.target.event] }]);
  }
  await insert(
    db,
    "action_cards",
    S.actions.map((c) => ({
      ...pid,
      urgency: c.urgency,
      audience: c.audience,
      trigger_kind: c.trigger,
      scenario_id: scenarioId.oh,
      evidence_event_id: eventId[c.event],
      title: c.title,
      body: c.body,
      status: "pending",
      created_at: weeksAgo(now, 2),
    }))
  );

}
