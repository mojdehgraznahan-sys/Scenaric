"use server";

// Matrix force-qualification gate — the server-action face of lib/force-qualify-core.ts.
// The core takes its Supabase client as an argument so the admin path can reuse it; this
// passes the RLS-scoped one. See that file's header for why the client can't be a parameter
// on an exported action.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { qualifyForceWith } from "@/lib/force-qualify-core";
import type { ForceCheck } from "@/lib/force-shape";

export async function qualifyForce(projectId: string, signalId: string): Promise<ForceCheck | null> {
  const check = await qualifyForceWith(createClient(), projectId, signalId);
  revalidatePath("/matrix");
  return check;
}
