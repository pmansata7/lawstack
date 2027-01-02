import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { runAdaptiveIntakeTurn } from "@/lib/adaptive-intake/service";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import { AiNotConfiguredError } from "@/lib/ai/org-provider";
import { isAbortLikeError } from "@/lib/ai/completion-retry";
import { formatIntakeSseEvent } from "@/lib/client-intake/intake-sse";

export const maxDuration = 60;

function computeAdaptiveProgress(
  coverage: { answeredQuestionIds?: string[] } | null | undefined,
  pendingCount: number,
  complete: boolean,
): number {
  if (complete) return 100;
  const answered = coverage?.answeredQuestionIds?.length ?? 0;
  if (answered === 0 && pendingCount === 0) return 0;
  const total = answered + pendingCount + 1;
  return Math.min(92, Math.round((answered / Math.max(total, 1)) * 100));
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const sessionRow = await prisma.intakeSession.findFirst({
    where: { case: caseByIdWhere(session, id) },
    select: {
      id: true,
      phase: true,
      pendingQuestions: true,
      coverage: true,
    },
  });

  const pendingQuestions = Array.isArray(sessionRow?.pendingQuestions)
    ? sessionRow.pendingQuestions
    : [];
  const coverage = (sessionRow?.coverage as { answeredQuestionIds?: string[] } | null) ?? null;
  const complete = sessionRow?.phase === "complete";

  return NextResponse.json({
    session: sessionRow
      ? {
          id: sessionRow.id,
          phase: sessionRow.phase,
          pendingQuestions: sessionRow.pendingQuestions,
        }
      : null,
    progress: computeAdaptiveProgress(coverage, pendingQuestions.length, complete),
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const [session, { id }, body] = await Promise.all([
    getSession(),
    params,
    req.json().catch(() => ({})),
  ]);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const input = {
    narrative: body.narrative as string | undefined,
    answer: body.answer as { questionId: string; answer: string } | undefined,
  };

  const scheduleIntakeAnalytics = (complete: boolean) => {
    const recordAnalytics = async () => {
      await logAnalyticsEvent(
        session.orgId,
        session.id,
        input.answer ? "intake.question_answered" : "intake.session_started",
        { caseId: id },
      );
      if (complete) {
        await logAnalyticsEvent(
          session.orgId,
          session.id,
          "intake.session_completed",
          { caseId: id },
        );
      }
    };
    try {
      after(recordAnalytics);
    } catch {
      void recordAnalytics();
    }
  };

  const wantsStream =
    Boolean(body.stream) ||
    Boolean(req.headers.get("accept")?.includes("text/event-stream"));

  if (!wantsStream) {
    try {
      const result = await runAdaptiveIntakeTurn(id, session.orgId, input, {
        signal: req.signal,
      });
      scheduleIntakeAnalytics(result.complete);
      const progress = computeAdaptiveProgress(
        result.session.coverage as { answeredQuestionIds?: string[] } | null,
        result.nextQuestions?.length ?? 0,
        Boolean(result.complete),
      );
      return NextResponse.json({ ...result, progress });
    } catch (error) {
      if (req.signal.aborted || isAbortLikeError(error)) {
        return NextResponse.json({ error: "Turn interrupted." }, { status: 499 });
      }
      if (error instanceof AiNotConfiguredError) {
        return NextResponse.json({ error: error.message }, { status: 503 });
      }
      if (error instanceof Error && error.message === "Case not found") {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      console.error("Adaptive intake error:", error);
      return NextResponse.json({ error: "Intake failed" }, { status: 500 });
    }
  }

  let markStreamFinished!: () => void;
  const streamFinished = new Promise<void>((resolve) => {
    markStreamFinished = resolve;
  });
  let completedTurn = false;
  let turnSucceeded = false;

  try {
    after(async () => {
      await streamFinished;
      if (!turnSucceeded) return;
      await logAnalyticsEvent(
        session.orgId,
        session.id,
        input.answer ? "intake.question_answered" : "intake.session_started",
        { caseId: id },
      );
      if (completedTurn) {
        await logAnalyticsEvent(
          session.orgId,
          session.id,
          "intake.session_completed",
          { caseId: id },
        );
      }
    });
  } catch {
    // Ignore outside request context
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: "delta" | "assistant_done" | "done" | "error", data: unknown) => {
        if (req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(formatIntakeSseEvent(event, data)));
        } catch {
          // Client disconnected
        }
      };

      try {
        const result = await runAdaptiveIntakeTurn(id, session.orgId, input, {
          signal: req.signal,
          streamCallbacks: {
            onAssistantDelta: (text) => send("delta", { text }),
            onAssistantComplete: (assistantMessage) =>
              send("assistant_done", { assistantMessage }),
          },
        });
        turnSucceeded = true;
        completedTurn = result.complete;
        const progress = computeAdaptiveProgress(
          result.session.coverage as { answeredQuestionIds?: string[] } | null,
          result.nextQuestions?.length ?? 0,
          Boolean(result.complete),
        );
        send("done", {
          complete: result.complete,
          nextQuestions: result.nextQuestions,
          evidenceRequests: result.evidenceRequests,
          progress,
          assistantMessage: result.assistantMessage,
          spokenMessage: result.spokenMessage,
          transcript: result.transcript,
        });
      } catch (error) {
        if (req.signal.aborted || isAbortLikeError(error)) {
          // Client cancelled/interrupted cleanly.
        } else if (error instanceof AiNotConfiguredError) {
          send("error", { error: error.message, status: 503 });
        } else if (error instanceof Error && error.message === "Case not found") {
          send("error", { error: "Not found", status: 404 });
        } else {
          console.error("Adaptive intake SSE error:", error);
          send("error", { error: "Intake failed", status: 500 });
        }
      } finally {
        markStreamFinished();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
