// Server-only. Backend build order §14 item 3 — global prompt scaffold + structured-
// output client wrapper, built once and reused by every AI-driven step (§4-§13).
// Never import this from a Client Component (same convention as ../supabase/server.ts).
import "server-only";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { AIGenerationFailedError, ResearchModeNotAllowedError } from "./errors";
import { AICreditsExhaustedError, isCreditsExhaustedApiError } from "./credits";

export { AIGenerationFailedError, ResearchModeNotAllowedError };

const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

// Was Opus (Anthropic's most expensive tier) for every one of this app's ~80 AI call sites —
// including trivial classification/narration tasks and a background classifier that runs on
// every page load app-wide (ai-matrix.ts's classifyMatrixBuckets). Sonnet is the standard
// mid-tier model for structured-output workloads like this one and costs a fraction of Opus
// per token; swapping it here (the one shared call site every `runStructured()` caller goes
// through) cuts cost across the whole app without touching any of the 37 action files
// themselves. If a specific call later turns out to need Opus-tier reasoning quality (the
// handful that already set `thinking: true`/`effort: "high"` — scenario building, narrative
// expansion, focal-question synthesis, strategy stress-testing — are the most likely
// candidates), that's a `model` override added to RunStructuredOptions for just those call
// sites, not a global change back.
const MODEL = "claude-sonnet-5";

// SCHWARTZ_METHODOLOGY_SKILL.md's "Where research mode (live web/news) is allowed vs.
// forbidden" section is the source of truth this enforces — live web/news access may only
// ever touch step 2 (Key forces), step 3 (Driving forces), and step 8 (Indicators/monitoring).
// Every other step reasons closed-book. This is a binding constraint, not documentation: the
// guard in runStructured below throws for any `step` outside this list that tries to attach
// `webSearch`, so a future caller can't silently reintroduce research access to a step that
// isn't allowed to have it.
export const RESEARCH_MODE_ALLOWED_STEPS: readonly string[] = [
  "signals.local_force_scan", // Step 2 — Key forces exploratory scan (ai-research-suggestions.ts)
  "signals.macro_trend_sweep", // Step 3 — Driving forces exploratory scan (ai-research-suggestions.ts)
  // Signals page "Ask AI" Group 1 "Find" prompts (SIGNALS_ASK_AI_PROMPTS.md) — same steps
  // 2/3 exploratory-research carve-out as the two above, staged into research_suggestions
  // under step:'find' (0035_research_suggestions_find_step.sql), never written directly.
  "signals.find.scan", // 1.1 Scan for forces I haven't captured
  "signals.find.oracle", // 1.2 Turn my oracle questions into forces
  "signals.find.actors", // 1.3 Profile the actors I don't control
  "signals.find.worst_case", // 1.4 What would make my worst case happen?
  "signals.find.blind_spot", // 1.5 Blind-spot sweep
  "signals.whats_missing", // Signals "What are you missing?" (ai-whats-missing.ts): up to 3 signals
  // for empty areas or real recent news, staged as suggested signals for the user to keep or remove
  "news_feed.pull", // Step 8 — daily ingestion job (ai-news-feed.ts's searchNewsItems), also
  // reused by Knowledge Base's manual "Pull recent news" button and the Dashboard's News Feed
  // pull (both pre-existing, same underlying call)
  "grounding.generate", // Signpost (ai-grounding.ts) — a deliberate carve-out: live-web-cited
  // early-warning indicators, treated as step-8-adjacent rather than narrative/storyline
  // generation proper, which stays closed-book everywhere else
  "events.generate_for_pole", // Signals Library v2 (ai-forces.ts) — per-pole "✦ Suggest":
  // drafts grounded, cited events for one empty pole of an existing Signal into
  // event_proposals; ordinary Steps-2/3-style research-allowed step, since nothing is
  // written to `events` until the user explicitly confirms a draft.
  "settings.research_chat", // Settings "Ask AI" freeform box's explicit, user-invoked "Research"
  // send action (ai-settings-chat.ts's askSettingsChat with research:true) — NOT a general
  // loosening of Step 1's closed-book rule. Only fires when the user clicks "Research" instead
  // of "Send" for that one message; the default "Send" path (step "settings.chat") stays
  // closed-book exactly as before. See SCHWARTZ_METHODOLOGY_SKILL.md's research-mode section.
  "onboarding.research_industry", // Onboarding v3 / Settings › Project industry research panel
  // (researchIndustry in ai-industry-research.ts) — runs only on an explicit click, at most 3
  // times per project per hour, and every finding lands as an UNCONFIRMED research_suggestion.
  // The narrative/focal question itself (generateNarrative) stays closed-book.
];

// §3 — reused verbatim by every AI call in every step below. Sent as a cached system
// block since it's byte-identical on every request.
export const SYSTEM_PREAMBLE = `You are Scenaric's AI — built to run Peter Schwartz's scenario-planning
method from "The Art of the Long View" on behalf of a CEO or Chief Strategy
Officer. Schwartz's method moves through distinct steps, each demanding a
different cognitive mode; the persona named at the top of the task prompt
below tells you which one to hold right now. Work strictly from the
project data provided in this request — the knowledge base, signals, axes,
and prior steps. Follow the definition of the current step exactly; do not
substitute a generic brainstorming approach.

Rules (violating any of these is a failure):
1. Never invent a fact, statistic, date, or named entity that is not present
   in the supplied context. If you need a plausible illustrative detail,
   you may generalize from a cited signal but must not state it as if it
   were sourced when it is inferred — mark inferred content in the
   \`inference\` field of your output, never inline in prose.
2. Every claim you output must be traceable to one or more input ids
   (signal_id / source_id / node_id). Populate \`grounded_in: [...]\` with
   those ids. If a claim has no grounding, do not include it.
3. If the input evidence is insufficient to complete the step
   confidently, return \`sufficient_evidence: false\` and a \`gap\`
   description instead of guessing. Do not pad with generic
   filler to look complete.
4. Output ONLY the JSON matching the provided schema. No prose outside
   the schema, no markdown, no preamble.
5. Never break the 2-axis / 4-quadrant structure, the 5-phase storyline
   structure, or the STEEP taxonomy (Social, Technological, Economic,
   Ecological, Political) — these are fixed by the method, not creative
   choices.
6. In any free-text/prose field (rationale, gap, description, summary,
   body, notes, and the like), refer to a signal/source/node by its
   title or name only — never by its id. IDs belong only in fields the
   schema explicitly types as an id or id array (signal_id, source_id,
   node_id, grounded_in, cites, and the like) — those are for the app's
   internal use, never for a human reader. If you're given both an id
   and a title/name for the same item, the id is not something to
   mention in prose under any circumstance.
7. The app's words for the user: what the method (and the task prompt
   below) calls a "force" or "driving force" is a "signal" to the user.
   In any free-text field a person reads, say "signal"/"signals", never
   "force", "forces" or "driving force". "Event" stays "event". Only
   enum values the schema fixes (e.g. a verdict of "force") keep their
   exact spelling, since those are for the app, not the reader.`;

interface RunStructuredOptions<T extends z.ZodTypeAny> {
  step: string;
  /** Null for calls that happen before a project exists (e.g. onboarding's focal-question
   *  refine) — the ai_runs row is still written, with project_id: null. */
  projectId: string | null;
  taskPrompt: string;
  input: unknown;
  schema: T;
  promptVersion?: string;
  /** Adaptive thinking on/off. Off (omitted) by default — matches "deterministic" calls
   *  (scoring, classification). Turn on for generative calls (narrative prose, storyline). */
  thinking?: boolean;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens?: number;
  /** Grants the model Anthropic's server-executed web_search tool for calls that need to
   *  ground against live, current information (Signpost, Plausibility score) rather than
   *  only the project's own stored data — off by default; every existing caller omits this
   *  and is unaffected. The final answer still comes back as schema-validated structured
   *  output via output_config below; web_search is an additional tool available in the same
   *  turn, not a replacement for it. Since runStructured only ever surfaces `parsed_output`,
   *  any call that turns this on should ask the model to report the real URLs/titles it
   *  found directly inside its own JSON output (e.g. a `citations` field) rather than relying
   *  on the caller to parse intermediate web_search_tool_result content blocks. */
  webSearch?: { maxUses?: number };
  /** Tags this call's ai_runs row so every call made during one batch (e.g. one cron
   *  invocation, across every project it touched) can be queried as a single unit later.
   *  Omitted by default — every existing caller is unaffected, the column just stays null. */
  batchId?: string;
  /** Tags this call's ai_runs row with the page/flow it came from (e.g. "onboarding") —
   *  useful for calls like onboarding's, which happen before a project exists and so can't
   *  be grouped by project_id the way every other step already can. Omitted by default —
   *  every existing caller is unaffected, the column just stays null. */
  page?: string;
  /** Opt-in, content-addressed cache: before calling Anthropic, look up the most recent
   *  successful ai_runs row for this exact (step, promptVersion, inputHash) and return it
   *  instead of making a new call — same model, same prompt version, same input should mean
   *  same answer, so there's nothing to regenerate. Off by default; every existing caller is
   *  unaffected until a step explicitly turns this on.
   *
   *  Deliberately opt-in, not default-on: some callers (e.g. an explicit "Regenerate" button
   *  that calls the exact same function an automatic effect does, like
   *  ai-narrative-tasks.ts's regenerateImplicationsTask) need a genuinely fresh call even when
   *  the input hasn't changed. Turning this on for a step is a promise that nothing reachable
   *  for that step ever needs "same input, different answer." */
  cache?: boolean;
  /** Opt-in failure backoff: if this exact (step, promptVersion, inputHash) already failed
   *  (logged with output_json: null) within the last `failureCooldownMs`, skip the Anthropic
   *  call entirely and throw AIGenerationFailedError immediately (attempts: 0, signaling "we
   *  didn't even try this time"). For a caller that runs automatically and silently on every
   *  page load (e.g. ai-matrix.ts's classifyMatrixBuckets) with no user-visible retry button,
   *  a final failure after 2 real attempts is rarely a transient blip worth re-trying on every
   *  subsequent load — this bounds that to once per cooldown window instead of forever. */
  failureCooldownMs?: number;
  /** The workspace this call's usage counts against (Settings › Billing). Normally left out:
   *  it's taken from the project, or for a call with no project yet (onboarding) from the
   *  signed-in user's workspace. Pass it only where neither exists, e.g. a background job. */
  orgId?: string | null;
}

// Admin client — same reasoning as logRun below: a cache lookup shouldn't depend on the
// acting user's own row permissions (it's a shared, content-addressed resource, not
// per-user data), and this is the only way to look up a pre-project call (project_id: null).
async function lookupCachedRun(args: { step: string; projectId: string | null; promptVersion: string; inputHash: string }): Promise<unknown | null> {
  const supabase = createAdminClient();
  let query = supabase
    .from("ai_runs")
    .select("output_json")
    .eq("step", args.step)
    .eq("prompt_version", args.promptVersion)
    .eq("input_hash", args.inputHash)
    .not("output_json", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  query = args.projectId ? query.eq("project_id", args.projectId) : query.is("project_id", null);
  const { data, error } = await query.maybeSingle();
  if (error) {
    console.error("[ai/client] cache lookup failed", error);
    return null;
  }
  return data ? data.output_json : null;
}

// Same admin-client reasoning as lookupCachedRun above. output_json is null exactly on the
// final-failure logRun call at the bottom of runStructured (a schema-validation/refusal
// failure after both retries) — never on a success, so this can't mistake a real answer for
// a failure.
async function lookupRecentFailure(args: { step: string; projectId: string | null; promptVersion: string; inputHash: string; withinMs: number }): Promise<boolean> {
  const supabase = createAdminClient();
  const sinceIso = new Date(Date.now() - args.withinMs).toISOString();
  let query = supabase
    .from("ai_runs")
    .select("id")
    .eq("step", args.step)
    .eq("prompt_version", args.promptVersion)
    .eq("input_hash", args.inputHash)
    .is("output_json", null)
    .gte("created_at", sinceIso)
    .limit(1);
  query = args.projectId ? query.eq("project_id", args.projectId) : query.is("project_id", null);
  const { data, error } = await query.maybeSingle();
  if (error) {
    // Fail OPEN here, unlike a cache-lookup error — a lookup failure should never be the
    // reason a classification that might otherwise succeed gets silently skipped.
    console.error("[ai/client] failure-cooldown lookup failed", error);
    return false;
  }
  return !!data;
}

function inputHashFor(input: unknown): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function confidenceFrom(output: unknown): string | null {
  if (output && typeof output === "object" && "confidence" in output) {
    const c = (output as Record<string, unknown>).confidence;
    return typeof c === "string" ? c : null;
  }
  return null;
}

// Which workspace an AI call belongs to (ai_runs.org_id, 0064). Project → org lookups are
// cached per server instance: a project never changes workspace. Best effort: a call is never
// blocked because its workspace couldn't be worked out; its usage is then logged without one.
const orgIdByProject = new Map<string, string>();
async function resolveOrgId(projectId: string | null, explicit: string | null | undefined): Promise<string | null> {
  if (explicit) return explicit;
  try {
    if (projectId) {
      const cached = orgIdByProject.get(projectId);
      if (cached) return cached;
      const { data, error } = await createAdminClient().from("projects").select("org_id").eq("id", projectId).maybeSingle();
      if (error) throw error;
      if (data?.org_id) {
        if (orgIdByProject.size > 1000) orgIdByProject.clear();
        orgIdByProject.set(projectId, data.org_id);
      }
      return data?.org_id ?? null;
    }
    // No project yet: the signed-in user's workspace (the viewed one, for a super admin in view-as).
    // Outside a user's request (e.g. a cron job) there's no session and this is null.
    const { data, error } = await createClient().rpc("current_org_id");
    if (error) throw error;
    return data ?? null;
  } catch (err) {
    console.error("[ai/client] couldn't work out the workspace for an AI call", err);
    return null;
  }
}

/** Token counts summed over every attempt of one runStructured call. */
type TokenUsage = Pick<Anthropic.Usage, "input_tokens" | "output_tokens"> & {
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
};
function addUsage(total: TokenUsage | null, u: Anthropic.Usage | null | undefined): TokenUsage | null {
  if (!u) return total;
  return {
    input_tokens: (total?.input_tokens ?? 0) + (u.input_tokens ?? 0),
    output_tokens: (total?.output_tokens ?? 0) + (u.output_tokens ?? 0),
    cache_creation_input_tokens: (total?.cache_creation_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    cache_read_input_tokens: (total?.cache_read_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
  };
}

async function logRun(args: {
  projectId: string | null;
  orgId: string | null;
  step: string;
  promptVersion: string;
  inputHash: string;
  outputJson: unknown | null;
  confidence: string | null;
  batchId: string | null;
  usedWebSearch: boolean;
  page: string | null;
  usage: TokenUsage | null;
}) {
  // Service-role client: audit-log writes shouldn't depend on the acting user's own row
  // permissions, and this is the only way to log a pre-project call (project_id: null),
  // which RLS could never admit for a request-scoped client anyway.
  const supabase = createAdminClient();
  const { error } = await supabase.from("ai_runs").insert({
    project_id: args.projectId,
    org_id: args.orgId,
    step: args.step,
    prompt_version: args.promptVersion,
    input_hash: args.inputHash,
    output_json: args.outputJson,
    model: MODEL,
    confidence: args.confidence,
    batch_id: args.batchId,
    used_web_search: args.usedWebSearch,
    page: args.page,
    input_tokens: args.usage?.input_tokens ?? null,
    output_tokens: args.usage?.output_tokens ?? null,
    cache_creation_input_tokens: args.usage?.cache_creation_input_tokens ?? null,
    cache_read_input_tokens: args.usage?.cache_read_input_tokens ?? null,
  });
  if (error) console.error("[ai/client] failed to log ai_runs", error);
}

// ai_service_status (0063): set when Anthropic says the account is out of credit, cleared by the
// next successful call. The banner (ai-credits-banner.tsx) reads it. Best effort: a failed
// write is logged, never allowed to hide the real AI result or error.
async function setCreditsExhausted(exhausted: boolean) {
  const supabase = createAdminClient();
  const now = new Date().toISOString();
  let query = supabase.from("ai_service_status").update({ credits_exhausted_at: exhausted ? now : null, updated_at: now }).eq("id", true);
  // Only the first failure sets the time; a success only writes when there is something to clear.
  query = exhausted ? query.is("credits_exhausted_at", null) : query.not("credits_exhausted_at", "is", null);
  const { error } = await query;
  if (error) console.error("[ai/client] failed to update ai_service_status", error);
}

/**
 * Runs one structured-output call against Claude, validated against `schema` via the
 * SDK's built-in structured-output support. Retries once on a schema-validation failure
 * or safety refusal; throws AIGenerationFailedError on a second failure. Every attempt
 * (success or final failure) is logged to ai_runs.
 */
export async function runStructured<T extends z.ZodTypeAny>(opts: RunStructuredOptions<T>): Promise<z.infer<T>> {
  const {
    step,
    projectId,
    taskPrompt,
    input,
    schema,
    effort = "medium",
    thinking = false,
    maxTokens = 4096,
    webSearch,
    batchId = null,
    page = null,
    cache = false,
    failureCooldownMs,
  } = opts;
  const promptVersion = opts.promptVersion || "v1";
  const inputHash = inputHashFor(input);
  // Looked up in parallel with the AI call itself; only needed when logging.
  const orgIdPromise = resolveOrgId(projectId, opts.orgId);

  // Loud, request-time enforcement of SCHWARTZ_METHODOLOGY_SKILL.md's research-mode policy —
  // fires before any Anthropic call is made, so a disallowed step can never silently get
  // research access even opportunistically. See RESEARCH_MODE_ALLOWED_STEPS above.
  if (webSearch && !RESEARCH_MODE_ALLOWED_STEPS.includes(step)) {
    throw new ResearchModeNotAllowedError(step);
  }

  if (cache) {
    const cached = await lookupCachedRun({ step, projectId, promptVersion, inputHash });
    if (cached !== null) {
      try {
        return schema.parse(cached);
      } catch (err) {
        // A stale row from before a schema change, most likely — fall through to a real call
        // rather than surface a confusing validation error for what's meant to be a transparent
        // optimization.
        console.error(`[ai/client] cached ai_runs row for step "${step}" no longer matches its schema — calling the model instead`, err);
      }
    }
  }

  if (failureCooldownMs) {
    const recentlyFailed = await lookupRecentFailure({ step, projectId, promptVersion, inputHash, withinMs: failureCooldownMs });
    if (recentlyFailed) {
      throw new AIGenerationFailedError(step, "schema_validation_failed", 0);
    }
  }

  const attempt = async (correction?: string) => {
    return anthropic.messages.parse({
      model: MODEL,
      max_tokens: maxTokens,
      ...(thinking ? { thinking: { type: "adaptive" } as const } : {}),
      ...(webSearch
        ? { tools: [{ type: "web_search_20250305" as const, name: "web_search" as const, max_uses: webSearch.maxUses ?? 5 }] }
        : {}),
      system: [
        { type: "text", text: SYSTEM_PREAMBLE, cache_control: { type: "ephemeral" } },
        { type: "text", text: taskPrompt },
      ],
      messages: [
        {
          role: "user",
          content: correction ? `${JSON.stringify(input)}\n\n${correction}` : JSON.stringify(input),
        },
      ],
      output_config: {
        format: zodOutputFormat(schema),
        effort,
      },
    });
  };

  let lastReason: "refusal" | "schema_validation_failed" = "schema_validation_failed";
  // Every attempt costs tokens, including one that's retried, so all of them count.
  let spent: TokenUsage | null = null;

  for (let i = 0; i < 2; i++) {
    // .parse() can either return parsed_output: null / stop_reason: "refusal" on a normal
    // response, OR throw directly (e.g. truncated/unparseable JSON from a cut-off
    // response) — both are retryable schema-validation failures, not fatal errors.
    let response;
    try {
      response = await attempt(
        i === 0 ? undefined : "Your previous response didn't validate against the required schema — return JSON matching it exactly."
      );
    } catch (err) {
      // A real API/transport error (auth, rate limit, permission, etc.) is not a retryable
      // schema-validation failure — masking it here would discard status/type the caller
      // needs (e.g. distinguishing "web search unavailable" from "model gave bad JSON").
      // Only genuine parse/shape failures (truncated/unparseable JSON) fall through to retry.
      if (isCreditsExhaustedApiError(err)) {
        // Out of Claude credit: retrying can't help, and every caller should say so plainly.
        await setCreditsExhausted(true);
        throw new AICreditsExhaustedError();
      }
      if (err instanceof Anthropic.APIError) throw err;
      lastReason = "schema_validation_failed";
      continue;
    }

    spent = addUsage(spent, response.usage);
    if (response.stop_reason === "refusal") {
      lastReason = "refusal";
      continue;
    }
    if (response.parsed_output == null) {
      lastReason = "schema_validation_failed";
      continue;
    }

    await logRun({
      projectId,
      orgId: await orgIdPromise,
      step,
      promptVersion,
      inputHash,
      outputJson: response.parsed_output,
      confidence: confidenceFrom(response.parsed_output),
      batchId,
      usedWebSearch: !!webSearch,
      page,
      usage: spent,
    });
    await setCreditsExhausted(false);
    return response.parsed_output;
  }

  await logRun({
    projectId,
    orgId: await orgIdPromise,
    step,
    promptVersion,
    inputHash,
    outputJson: null,
    confidence: null,
    batchId,
    usedWebSearch: !!webSearch,
    page,
    usage: spent,
  });
  throw new AIGenerationFailedError(step, lastReason, 2);
}
