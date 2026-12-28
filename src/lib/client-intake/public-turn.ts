import type { ClientIntakeLink } from "@prisma/client";
import {
  getPublicIntakeMeta,
  runClientIntakeTurn,
} from "@/lib/client-intake/service";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import {
  CLIENT_INTAKE_UNAVAILABLE_MESSAGE,
  PlatformClientIntakeNotConfiguredError,
} from "@/lib/client-intake/resolve-ai-provider";

export type PublicIntakeTurnInput = {
  narrative?: string;
  answer?: { questionId: string; answer: string };
};

export type PublicIntakeTurnResult =
  | {
      ok: true;
      complete: boolean;
      nextQuestions: Array<{ id: string; prompt: string; whyItMatters?: string }>;
      evidenceRequests: Array<{ title: string; reason: string }>;
      progress: number;
    }
  | { ok: false; status: number; error: string };

export async function executePublicIntakeTurn(
  link: ClientIntakeLink,
  input: PublicIntakeTurnInput,
): Promise<PublicIntakeTurnResult> {
  const narrative = input.narrative?.trim();
  const answer = input.answer
    ? {
        questionId: input.answer.questionId,
        answer: input.answer.answer.trim(),
      }
    : undefined;

  if (!narrative && !answer) {
    return { ok: false, status: 400, error: "Send a narrative or an answer to continue." };
  }

  if (narrative && narrative.length < 20 && !answer) {
    return {
      ok: false,
      status: 400,
      error: "Please share a bit more detail (at least 20 characters).",
    };
  }

  try {
    const wasPending = link.status === "PENDING";
    const result = await runClientIntakeTurn(link, { narrative, answer });

    if (wasPending) {
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.client_submission_started",
        { linkId: link.id, caseId: link.caseId },
      );
    }
    if (result.complete) {
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.client_submission_completed",
        { linkId: link.id, caseId: link.caseId },
      );
      await logAnalyticsEvent(
        link.organizationId,
        link.createdByUserId,
        "intake.session_completed",
        { caseId: link.caseId, clientLinkId: link.id, source: "client" },
      );
    }

    return {
      ok: true,
      complete: result.complete,
      nextQuestions: result.nextQuestions ?? [],
      evidenceRequests: result.evidenceRequests ?? [],
      progress: result.progress ?? (result.complete ? 100 : 0),
    };
  } catch (error) {
    if (error instanceof PlatformClientIntakeNotConfiguredError) {
      return {
        ok: false,
        status: 503,
        error: CLIENT_INTAKE_UNAVAILABLE_MESSAGE,
      };
    }
    if (error instanceof Error && error.message.includes("describing")) {
      return { ok: false, status: 400, error: error.message };
    }
    if (
      error instanceof SyntaxError ||
      (error instanceof Error &&
        (error.message.includes("Model returned an empty") ||
          error.message.includes("JSON")))
    ) {
      return {
        ok: false,
        status: 502,
        error: "We couldn't process that step. Please try again.",
      };
    }
    const errRecord = error as { status?: unknown; code?: unknown; message?: unknown };
    if (errRecord?.status === 429) {
      return {
        ok: false,
        status: 429,
        error: "Intake is busy right now. Please wait a moment and try again.",
      };
    }
    console.error("Public client intake turn error:", {
      linkId: link.id,
      status: errRecord?.status,
      code: errRecord?.code,
      message: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, status: 500, error: "Something went wrong. Try again." };
  }
}

export async function getCompletedPublicIntakeResponse(link: ClientIntakeLink) {
  const meta = await getPublicIntakeMeta(link);
  return { complete: true, meta };
}