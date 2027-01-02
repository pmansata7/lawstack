import { after } from "next/server";
import type { ClientIntakeLink } from "@prisma/client";
import {
  getPublicIntakeMeta,
  runClientIntakeTurn,
} from "@/lib/client-intake/service";
import { getClientIntakeLinkByToken } from "@/lib/client-intake/validate-link";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import {
  logIntakeTurnLatency,
  logIntakeVoiceSttPath,
  type IntakeVoiceSttPath,
} from "@/lib/client-intake/intake-analytics";
import { resolveIntakeVoiceSttPathForTelemetry } from "@/lib/client-intake/public-turn-request";
import { classifyPublicIntakeTurnError } from "@/lib/client-intake/public-turn-errors";
import {
  CLIENT_INTAKE_UNAVAILABLE_MESSAGE,
  PlatformClientIntakeNotConfiguredError,
} from "@/lib/client-intake/resolve-ai-provider";
import { publicIntakeTurnValidationError } from "@/lib/client-intake/public-turn-validation";
import type { AdaptiveStreamCallbacks } from "@/lib/adaptive-intake/stream-adaptive-completion";

import { isAbortLikeError } from "@/lib/ai/completion-retry";

export type PublicIntakeTurnInput = {
  narrative?: string;
  answer?: { questionId: string; answer: string };
  /** When true, allow shorter first narrative (voice transcription). */
  fromVoice?: boolean;
  /** Optional client telemetry for voice STT path (browser vs whisper). */
  voiceSttPath?: IntakeVoiceSttPath;
};

export { publicIntakeTurnValidationError } from "@/lib/client-intake/public-turn-validation";

export type PublicIntakeTurnResult =
  | {
      ok: true;
      complete: boolean;
      nextQuestions: Array<{ id: string; prompt: string; whyItMatters?: string }>;
      evidenceRequests: Array<{ title: string; reason: string }>;
      progress: number;
      assistantMessage: string | null;
      spokenMessage: string | null;
      transcript: Array<{ role: "user" | "assistant"; text: string }>;
      meta?: Awaited<ReturnType<typeof getPublicIntakeMeta>>;
    }
  | { ok: false; status: number; error: string; aborted?: boolean };

export async function executePublicIntakeTurn(
  link: ClientIntakeLink,
  input: PublicIntakeTurnInput,
  options?: {
    streamCallbacks?: AdaptiveStreamCallbacks;
    schedulePostTask?: (task: () => Promise<void> | void) => void;
    signal?: AbortSignal;
  },
): Promise<PublicIntakeTurnResult> {
  const narrative = input.narrative?.trim();
  const answer = input.answer
    ? {
        questionId: input.answer.questionId,
        answer: input.answer.answer.trim(),
      }
    : undefined;

  const hasPriorNarrative =
    Boolean(link.prefill) ||
    (Array.isArray(link.intakeMessages) && link.intakeMessages.length > 0) ||
    link.status !== "PENDING";

  const validationError = publicIntakeTurnValidationError(input, {
    hasPriorNarrative,
  });
  if (validationError) {
    return { ok: false, status: 400, error: validationError };
  }

  try {
    const turnStarted = Date.now();
    const wasPending = link.status === "PENDING";
    const result = await runClientIntakeTurn(link, { narrative, answer }, options);
    const latencyMs = Date.now() - turnStarted;
    const sttPath = resolveIntakeVoiceSttPathForTelemetry(input);

    // Refresh meta on completion so newly created standalone matters immediately expose
    // caseTitle, completedAt, and documentUploadEnabled=true without a page reload.
    let completedMeta: Awaited<ReturnType<typeof getPublicIntakeMeta>> | undefined;
    if (result.complete) {
      const refreshedLink = await getClientIntakeLinkByToken(link.token);
      if (refreshedLink) {
        completedMeta = await getPublicIntakeMeta(refreshedLink);
      }
    }

    const logTurnTelemetry = async () => {
      const timing = "intakeTiming" in result ? result.intakeTiming : undefined;
      await Promise.allSettled([
        logIntakeVoiceSttPath(link.organizationId, link.createdByUserId, sttPath, {
          linkId: link.id,
          caseId: link.caseId,
        }),
        logIntakeTurnLatency(link.organizationId, link.createdByUserId, latencyMs, {
          linkId: link.id,
          caseId: link.caseId,
          complete: result.complete,
          casePrefillMs: timing?.casePrefillMs,
          adaptiveMs: timing?.adaptiveMs,
          parallelFirstTurn: timing?.parallelFirstTurn,
        }),
      ]);
    };

    const logEvents = async () => {
      const tasks: Promise<unknown>[] = [logTurnTelemetry()];
      if (wasPending) {
        tasks.push(
          logAnalyticsEvent(
            link.organizationId,
            link.createdByUserId,
            "intake.client_submission_started",
            { linkId: link.id, caseId: link.caseId },
          ),
        );
      }
      if (result.complete) {
        tasks.push(
          logAnalyticsEvent(
            link.organizationId,
            link.createdByUserId,
            "intake.client_submission_completed",
            { linkId: link.id, caseId: link.caseId },
          ),
          logAnalyticsEvent(
            link.organizationId,
            link.createdByUserId,
            "intake.session_completed",
            { caseId: link.caseId, clientLinkId: link.id, source: "client" },
          ),
        );
      }
      await Promise.allSettled(tasks);
    };

    if (options?.schedulePostTask) {
      options.schedulePostTask(logEvents);
    } else {
      try {
        after(logEvents);
      } catch {
        void logEvents();
      }
    }

    return {
      ok: true,
      complete: result.complete,
      nextQuestions: result.nextQuestions ?? [],
      evidenceRequests: result.evidenceRequests ?? [],
      progress: result.progress ?? (result.complete ? 100 : 0),
      assistantMessage: result.assistantMessage ?? null,
      spokenMessage: result.spokenMessage ?? null,
      transcript: result.transcript ?? [],
      ...(completedMeta ? { meta: completedMeta } : {}),
    };
  } catch (error) {
    if (options?.signal?.aborted || isAbortLikeError(error)) {
      return { ok: false, status: 499, error: "Turn interrupted.", aborted: true };
    }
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
    const classified = classifyPublicIntakeTurnError(error);
    if (classified) {
      return { ok: false, ...classified };
    }
    const errRecord = error as { status?: unknown; code?: unknown; message?: unknown };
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