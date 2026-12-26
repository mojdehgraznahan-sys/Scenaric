"use server";

// AI token usage and its estimated cost. Costs come from src/lib/ai/usage-cost.ts (the one
// price table), since the Anthropic API returns token counts, never prices.
//  * getWorkspaceAiUsage — Settings › Billing: the whole workspace.
//  * getProjectAiUsage — one project, for GET /projects/:id/ai-usage (no longer used by the UI).
import { createClient } from "@/lib/supabase/server";
import { summariseWorkspaceUsage, type WorkspaceAiUsage } from "@/lib/ai/workspace-usage";
import { estimateCostUsd } from "@/lib/ai/usage-cost";

export interface ProjectAiUsage {
  callCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
  estimatedCostUsd: number;
}

export async function getProjectAiUsage(projectId: string): Promise<ProjectAiUsage> {
  const supabase = createClient();

  const { data, error } = await supabase.rpc("project_ai_token_totals", { p_project_id: projectId }).single();
  if (error) throw error;

  const inputTokens = data.input_tokens;
  const outputTokens = data.output_tokens;
  const cacheCreationInputTokens = data.cache_creation_input_tokens;
  const cacheReadInputTokens = data.cache_read_input_tokens;

  const estimatedCostUsd = estimateCostUsd({ inputTokens, outputTokens, cacheCreationInputTokens, cacheReadInputTokens });

  return {
    callCount: data.call_count,
    inputTokens,
    outputTokens,
    cacheCreationInputTokens,
    cacheReadInputTokens,
    estimatedCostUsd,
  };
}

// The signed-in user's workspace AI usage — this month, last month, all time, recent months
// and each project — from workspace_ai_usage() (0064), which only reads the caller's own
// workspace. Nothing is charged: during the beta this is shown for information only.
export async function getWorkspaceAiUsage(): Promise<WorkspaceAiUsage> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("workspace_ai_usage");
  if (error) throw error;
  return summariseWorkspaceUsage(data ?? []);
}
