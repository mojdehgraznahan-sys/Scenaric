import { NextResponse } from "next/server";
import { askMatrixChat } from "@/lib/actions/ai-matrix-chat";
import { errorResponse } from "@/lib/api/error-response";

// Matrix "Ask anything…" chat (Phase 3), alongside the fixed task menu at /matrix/ask-ai.
// Body: { question, signalId? } — signalId is the force selected on the Matrix, if any; the
// server loads everything else itself.
export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: { id: string } }) {
  let body: { question?: string; signalId?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body.question || !body.question.trim()) {
    return NextResponse.json({ error: "question is required." }, { status: 400 });
  }

  try {
    return NextResponse.json(
      await askMatrixChat({ projectId: params.id, question: body.question, signalId: typeof body.signalId === "string" ? body.signalId : null })
    );
  } catch (err) {
    return errorResponse(err);
  }
}
