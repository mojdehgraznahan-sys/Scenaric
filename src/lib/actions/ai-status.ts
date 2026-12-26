"use server";

// Read side of ai_service_status (0063): when Claude credits ran out, or null while they're fine.
// Read with the caller's own session (RLS lets any signed-in user read the one row). Never
// throws: before 0063 is run, or on any read error, it reports "fine" so the banner stays away.
import { createClient } from "@/lib/supabase/server";

export async function getAiServiceStatus(): Promise<{ creditsExhaustedAt: string | null }> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase.from("ai_service_status").select("credits_exhausted_at").eq("id", true).maybeSingle();
    if (error) {
      console.error("[ai-status] failed to read ai_service_status", error);
      return { creditsExhaustedAt: null };
    }
    return { creditsExhaustedAt: data?.credits_exhausted_at ?? null };
  } catch (err) {
    console.error("[ai-status] failed to read ai_service_status", err);
    return { creditsExhaustedAt: null };
  }
}
