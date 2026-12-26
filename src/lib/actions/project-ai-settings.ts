"use server";

// GET/PATCH /projects/:id/ai-settings — the Settings page's "AI Analyst" tab, previously 4
// toggles with pure local useState and zero persistence or behavioral effect. Also read by
// sources.ts (auto_extract_insights), ai-news-items.ts (suggest_from_news_feeds),
// weekly-digest.ts (weekly_digest), indicators-monitoring.ts (daily_indicator_monitoring),
// decision-scan.ts (daily_decision_scan), and ai-strategy.ts/ai-storyline.ts (strict_schwartz_mode)
// — this file is the single place that knows the default values, so "no row yet" behaves
// identically everywhere rather than each caller guessing its own default.
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { ValidationError } from "@/lib/ai/errors";
import { FREQUENCY_COLUMN, isJobFrequency } from "@/lib/scheduling";

export type ProjectAiSettings = Omit<Database["public"]["Tables"]["project_ai_settings"]["Row"], "updated_at">;

const COLUMNS =
  "project_id, auto_extract_insights, suggest_from_news_feeds, weekly_digest, strict_schwartz_mode, daily_indicator_monitoring, daily_decision_scan, news_feed_frequency, decision_scan_frequency, indicator_monitoring_frequency, digest_frequency";

// Matches project_ai_settings' own column defaults exactly — a project with no row yet
// behaves identically to one whose row was just inserted with all defaults.
const DEFAULT_SETTINGS: Omit<ProjectAiSettings, "project_id"> = {
  auto_extract_insights: true,
  // Off since 0058 — the daily news-feed cron runs only for projects that opt in.
  suggest_from_news_feeds: false,
  weekly_digest: false,
  strict_schwartz_mode: true,
  // Off, so a project costs nothing on a schedule until someone asks it to. See 0056.
  daily_indicator_monitoring: false,
  daily_decision_scan: false,
  // How often each scheduled AI job runs (0067). Off until someone chooses a frequency; the
  // four booleans above are the old daily switches, kept in the table but no longer read.
  news_feed_frequency: "off",
  decision_scan_frequency: "off",
  indicator_monitoring_frequency: "off",
  digest_frequency: "off",
};

export async function getProjectAiSettings(projectId: string, supabaseClient?: SupabaseClient<Database>): Promise<ProjectAiSettings> {
  const supabase = supabaseClient ?? createClient();
  const { data, error } = await supabase
    .from("project_ai_settings")
    .select(COLUMNS)
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw error;
  return data ?? { project_id: projectId, ...DEFAULT_SETTINGS };
}

export async function updateProjectAiSettings(projectId: string, patch: Partial<Omit<ProjectAiSettings, "project_id">>): Promise<ProjectAiSettings> {
  for (const column of Object.values(FREQUENCY_COLUMN)) {
    if (column in patch && !isJobFrequency(patch[column])) throw new ValidationError("Choose Off, Weekly, Monthly, Quarterly or Yearly.");
  }
  const supabase = createClient();
  const { data, error } = await supabase
    .from("project_ai_settings")
    .upsert({ project_id: projectId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "project_id" })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  revalidatePath("/settings");
  return data;
}
