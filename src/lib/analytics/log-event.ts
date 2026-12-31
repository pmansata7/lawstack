import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { scheduleAfter } from "@/lib/server/schedule-after";

export type AnalyticsEventName =
  | "onboarding.step_completed"
  | "onboarding.dismissed"
  | "case.created"
  | "case.example_loaded"
  | "intake.session_started"
  | "intake.question_answered"
  | "intake.session_completed"
  | "intake.client_link_created"
  | "intake.client_link_emailed"
  | "intake.client_upload_link_emailed"
  | "intake.client_submission_started"
  | "intake.client_submission_completed"
  | "intake.turn_latency_ms"
  | "intake.voice_stt_path"
  | "intake.tts_stream_ms"
  | "analysis.run"
  | "draft.generated"
  | "draft.review_run"
  | "draft.exported"
  | "integration.export_stub"
  | "eval.run";

export async function logAnalyticsEvent(
  organizationId: string,
  userId: string,
  name: AnalyticsEventName,
  properties?: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.analyticsEvent.create({
      data: {
        organizationId,
        userId,
        name,
        properties: (properties ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (error) {
    console.warn("Analytics event skipped:", name, error);
  }
}

export function scheduleAnalyticsEvent(
  organizationId: string,
  userId: string,
  name: AnalyticsEventName,
  properties?: Record<string, unknown>,
): void {
  scheduleAfter(
    () => logAnalyticsEvent(organizationId, userId, name, properties),
    `analytics:${name}`,
  );
}
