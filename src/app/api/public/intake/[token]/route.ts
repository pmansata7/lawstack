import { after, NextRequest, NextResponse } from "next/server";
import {
  intakeAccessDeniedResponse,
  isIntakeAccessLocked,
  issueIntakeAccessTicket,
  withIntakeAccessTicket,
} from "@/lib/client-intake/intake-access";
import { INTAKE_ACCESS_TICKET_HEADER } from "@/lib/client-intake/intake-access-contract";
import type { ClientIntakeLink } from "@prisma/client";
import {
  getClientIntakeLinkByToken,
  clientIntakeLinkError,
} from "@/lib/client-intake/validate-link";
import {
  getPublicIntakeMeta,
  savePublicIntakeContact,
} from "@/lib/client-intake/service";
import {
  CLIENT_CONTACT_REQUIRED_ERROR,
  hasRequiredClientContact,
  validateClientIntakeContact,
} from "@/lib/client-intake/contact";
import {
  executePublicIntakeTurn,
  getCompletedPublicIntakeResponse,
} from "@/lib/client-intake/public-turn";
import { buildPublicIntakeTurnResponse } from "@/lib/client-intake/public-turn-response";
import { parsePublicIntakeVoiceSttPath } from "@/lib/client-intake/public-turn-request";
import { publicIntakeTurnValidationError } from "@/lib/client-intake/public-turn-validation";
import { formatIntakeSseEvent } from "@/lib/client-intake/intake-sse";
import { sendPublicIntakeContinuationEmail } from "@/lib/client-intake/public-lifecycle-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { PUBLIC_INTAKE_BUSY_MESSAGE } from "@/lib/client-intake/public-turn-errors";

/**
 * An intake that was open gets locked the first time contact details are saved to it,
 * so the client keeps working in the same tab via the ticket returned here.
 */
async function withNewIntakeAccessTicket(
  response: NextResponse,
  wasLocked: boolean,
  link: Pick<ClientIntakeLink, "id" | "clientEmail">,
): Promise<NextResponse> {
  if (wasLocked) return response;
  return withIntakeAccessTicket(response, await issueIntakeAccessTicket(link));
}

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
  const denied = intakeAccessDeniedResponse(_req, link);
  if (denied) return denied;

  const meta = await getPublicIntakeMeta(link);
  return NextResponse.json({ meta });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake-contact:${token}:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSec ?? 60);
  }

  const [link, body] = await Promise.all([
    getClientIntakeLinkByToken(token),
    req.json().catch(() => ({})),
  ]);
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired" || !link) {
    return NextResponse.json({ error: "This intake link is not available." }, { status: 404 });
  }
  const wasLocked = isIntakeAccessLocked(link);
  const denied = intakeAccessDeniedResponse(req, link);
  if (denied) return denied;
  if (err === "completed") {
    return NextResponse.json(await getCompletedPublicIntakeResponse(link));
  }

  const validated = validateClientIntakeContact({
    name: body?.name ?? body?.clientName,
    email: body?.email ?? body?.clientEmail,
    phone: body?.phone ?? body?.clientPhone,
  });
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error, fieldErrors: validated.fieldErrors },
      { status: 400 },
    );
  }

  const previousEmail = link.clientEmail?.trim().toLowerCase() ?? "";
  const updatedLink = await savePublicIntakeContact(link, validated.contact);

  let emailSent = false;
  if (
    updatedLink.source === "FIRM_PORTAL" &&
    (!updatedLink.publicLinkEmailSentAt || previousEmail !== validated.contact.email)
  ) {
    const emailRes = await sendPublicIntakeContinuationEmail({
      link: updatedLink,
      origin: req.nextUrl.origin,
    }).catch((err) => {
      console.warn("[public-intake] Failed to send 30-day continuation email on contact update:", err);
      return { ok: false as const, error: "Email delivery failed" };
    });
    emailSent = emailRes.ok;
  }

  const meta = await getPublicIntakeMeta(updatedLink);
  return withNewIntakeAccessTicket(
    NextResponse.json({
      contact: validated.contact,
      contactComplete: true,
      emailSent,
      meta,
    }),
    wasLocked,
    updatedLink,
  );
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
  const wasLocked = isIntakeAccessLocked(link);
  const denied = intakeAccessDeniedResponse(req, link);
  if (denied) return denied;
  if (err === "completed") {
    return NextResponse.json(await getCompletedPublicIntakeResponse(link));
  }

  let activeLink = link;
  if (body?.contact && typeof body.contact === "object") {
    const validatedContact = validateClientIntakeContact({
      name: body.contact.name ?? body.contact.clientName,
      email: body.contact.email ?? body.contact.clientEmail,
      phone: body.contact.phone ?? body.contact.clientPhone,
    });
    if (!validatedContact.ok) {
      return NextResponse.json(
        {
          error: validatedContact.error,
          fieldErrors: validatedContact.fieldErrors,
          code: "CONTACT_REQUIRED",
        },
        { status: 400 },
      );
    }
    activeLink = await savePublicIntakeContact(activeLink, validatedContact.contact);
  }

  if (!hasRequiredClientContact(activeLink)) {
    return NextResponse.json(
      {
        error: CLIENT_CONTACT_REQUIRED_ERROR,
        code: "CONTACT_REQUIRED",
      },
      { status: 400 },
    );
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
    const result = await executePublicIntakeTurn(activeLink, turnInput, {
      signal: req.signal,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return withNewIntakeAccessTicket(
      NextResponse.json(buildPublicIntakeTurnResponse(result)),
      wasLocked,
      activeLink,
    );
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
        if (req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(formatIntakeSseEvent(event, data)));
        } catch {
          // Client disconnected mid-stream.
        }
      };

      try {
        const result = await executePublicIntakeTurn(activeLink, turnInput, {
          signal: req.signal,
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
          if (!result.aborted) {
            send("error", { error: result.error, status: result.status });
          }
        } else {
          send("done", buildPublicIntakeTurnResponse(result));
        }
      } catch (error) {
        if (!req.signal.aborted) {
          console.error("Public intake SSE turn error:", error);
          send("error", { error: "Something went wrong. Try again.", status: 500 });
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

  const streamHeaders = new Headers({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (!wasLocked) {
    const ticket = await issueIntakeAccessTicket(activeLink);
    if (ticket) streamHeaders.set(INTAKE_ACCESS_TICKET_HEADER, ticket);
  }

  return new Response(stream, { status: 200, headers: streamHeaders });
}