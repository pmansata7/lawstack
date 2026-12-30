import { after, NextRequest, NextResponse } from "next/server";
import {
  getClientIntakeLinkByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import {
  getPublicIntakeMeta,
} from "@/lib/client-intake/service";
import {
  executePublicIntakeTurn,
  getCompletedPublicIntakeResponse,
} from "@/lib/client-intake/public-turn";
import { buildPublicIntakeTurnResponse } from "@/lib/client-intake/public-turn-response";
import { parsePublicIntakeVoiceSttPath } from "@/lib/client-intake/public-turn-request";
import { publicIntakeTurnValidationError } from "@/lib/client-intake/public-turn-validation";
import { formatIntakeSseEvent } from "@/lib/client-intake/intake-sse";
import { checkRateLimit } from "@/lib/rate-limit";
import { PUBLIC_INTAKE_BUSY_MESSAGE } from "@/lib/client-intake/public-turn-errors";

export const maxDuration = 60;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

function rateLimitedResponse(retryAfterSec: number) {
  return NextResponse.json(
    { error: PUBLIC_INTAKE_BUSY_MESSAGE },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSec) },
    },
  );
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const link = await getClientIntakeLinkByToken(token);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired") {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (!link) {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }

  const meta = await getPublicIntakeMeta(link);
  return NextResponse.json({ meta });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake:${token}:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSec ?? 60);
  }

  const [link, body] = await Promise.all([
    getClientIntakeLinkByToken(token),
    req.json().catch(() => ({})),
  ]);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired") {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (!link) {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  if (err === "completed") {
    return NextResponse.json(await getCompletedPublicIntakeResponse(link));
  }

  const narrative =
    typeof body.narrative === "string" ? body.narrative.trim() : undefined;
  const answer =
    body.answer &&
    typeof body.answer === "object" &&
    typeof body.answer.questionId === "string" &&
    typeof body.answer.answer === "string"
      ? {
          questionId: body.answer.questionId,
          answer: body.answer.answer.trim(),
        }
      : undefined;

  const fromVoice = Boolean(body.fromVoice);
  const voiceSttPath = parsePublicIntakeVoiceSttPath(body.voiceSttPath);
  const turnInput = { narrative, answer, fromVoice, voiceSttPath };

  const wantsStream =
    Boolean(body.stream) ||
    Boolean(req.headers.get("accept")?.includes("text/event-stream"));

  if (!wantsStream) {
    const result = await executePublicIntakeTurn(link, turnInput);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(buildPublicIntakeTurnResponse(result));
  }

  const hasPriorNarrative =
    Boolean(link.prefill) ||
    (Array.isArray(link.intakeMessages) && link.intakeMessages.length > 0) ||
    link.status !== "PENDING";
  const validationError = publicIntakeTurnValidationError(turnInput, {
    hasPriorNarrative,
  });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  let markStreamFinished!: () => void;
  const streamFinished = new Promise<void>((resolve) => {
    markStreamFinished = resolve;
  });
  const deferredTasks: Array<() => Promise<void> | void> = [];

  // Register `after()` synchronously within the Route Handler scope so Vercel waitUntil
  // keeps the function alive until deferred casePrefill and analytics finish.
  try {
    after(async () => {
      await streamFinished;
      await Promise.allSettled(deferredTasks.map((task) => task()));
    });
  } catch {
    void streamFinished.then(() =>
      Promise.allSettled(deferredTasks.map((task) => task())),
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: "delta" | "assistant_done" | "done" | "error", data: unknown) => {
        try {
          controller.enqueue(encoder.encode(formatIntakeSseEvent(event, data)));
        } catch {
          // Client disconnected mid-stream; let server persistence finish cleanly.
        }
      };

      try {
        const result = await executePublicIntakeTurn(link, turnInput, {
          streamCallbacks: {
            onAssistantDelta: (text) => send("delta", { text }),
            onAssistantComplete: (assistantMessage) =>
              send("assistant_done", { assistantMessage }),
          },
          schedulePostTask: (task) => {
            deferredTasks.push(task);
          },
        });
        if (!result.ok) {
          send("error", { error: result.error, status: result.status });
        } else {
          send("done", buildPublicIntakeTurnResponse(result));
        }
      } catch (error) {
        console.error("Public intake SSE turn error:", error);
        send("error", { error: "Something went wrong. Try again.", status: 500 });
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