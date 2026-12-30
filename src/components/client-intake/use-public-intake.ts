"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { IntakeTranscriptEntry } from "@/lib/client-intake/transcript";
import { publicIntakeFetchErrorMessage } from "@/lib/client-intake/public-intake-fetch";
import {
  publicIntakeMetaReflectsPendingTurn,
  turnPayloadFromPublicIntakeMeta,
} from "@/lib/client-intake/public-intake-sync";
import { consumeIntakeSseStream } from "@/lib/client-intake/intake-sse";

export type { IntakeTranscriptEntry };

export type IntakeQuestion = {
  id: string;
  prompt: string;
  whyItMatters?: string;
};

export type IntakeVoiceMeta = {
  phoneNumber: string | null;
  voicePin: string | null;
  phoneWebhookUrl: string | null;
  browserOnly?: boolean;
  ttsAvailable?: boolean;
};

export type IntakeMeta = {
  firmName: string;
  caseTitle: string | null;
  documentUploadEnabled?: boolean;
  label: string | null;
  complete: boolean;
  progress: number;
  pendingQuestions: IntakeQuestion[];
  evidenceNeeds: Array<{ title: string; reason: string }>;
  intakeAvailable?: boolean;
  transcript?: IntakeTranscriptEntry[];
  voice?: IntakeVoiceMeta;
};

export type PublicIntakeTurnResponse = {
  complete: boolean;
  nextQuestions: IntakeQuestion[];
  progress: number;
  evidenceRequests?: Array<{ title: string; reason: string }>;
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  transcript?: IntakeTranscriptEntry[];
  meta?: IntakeMeta;
};

export type UsePublicIntakeOptions = {
  initialMeta?: IntakeMeta | null;
  initialUnavailable?: boolean;
};

export function usePublicIntake(token: string, options?: UsePublicIntakeOptions) {
  const hasServerState =
    options?.initialMeta !== undefined || Boolean(options?.initialUnavailable);
  const initialMeta = options?.initialMeta ?? null;

  const [meta, setMeta] = useState<IntakeMeta | null>(initialMeta);
  const [loading, setLoading] = useState(!hasServerState);
  const [submitting, setSubmitting] = useState(false);
  const [questions, setQuestions] = useState<IntakeQuestion[]>(
    initialMeta?.pendingQuestions ?? [],
  );
  const [complete, setComplete] = useState(Boolean(initialMeta?.complete));
  const [progress, setProgress] = useState(initialMeta?.progress ?? 0);
  const [evidenceNeeds, setEvidenceNeeds] = useState<IntakeMeta["evidenceNeeds"]>(
    initialMeta?.evidenceNeeds ?? [],
  );
  const [unavailable, setUnavailable] = useState(Boolean(options?.initialUnavailable));
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<IntakeTranscriptEntry[]>(
    initialMeta?.transcript ?? [],
  );
  const [optimisticUserMessage, setOptimisticUserMessage] = useState<string | null>(null);
  const [streamingAssistantMessage, setStreamingAssistantMessage] = useState<string>("");

  const loadMeta = useCallback(async () => {
    const res = await fetch(`/api/public/intake/${token}`, { cache: "no-store" });
    if (!res.ok) {
      setUnavailable(true);
      return;
    }
    const data = await res.json();
    const m = data.meta as IntakeMeta;
    setMeta(m);
    setQuestions(m.pendingQuestions ?? []);
    setComplete(m.complete);
    setProgress(m.progress ?? 0);
    setEvidenceNeeds(m.evidenceNeeds ?? []);
    setTranscript(m.transcript ?? []);
    setUnavailable(false);
  }, [token]);

  useEffect(() => {
    if (hasServerState) return;
    void (async () => {
      setLoading(true);
      await loadMeta();
      setLoading(false);
    })();
  }, [hasServerState, loadMeta]);

  const submitTurn = useCallback(
    async (payload: {
      narrative?: string;
      answer?: { questionId: string; answer: string };
      fromVoice?: boolean;
      voiceSttPath?: "browser" | "whisper";
      /** Inline banner (Type tab) vs toast (Talk). Defaults to inline only. */
      errorSurface?: "inline" | "toast";
      /** Fired as soon as assistantMessage finishes streaming (before DB persistence finishes). */
      onAssistantDone?: (assistantMessage: string) => void;
    }) => {
      const { errorSurface = "inline", onAssistantDone, ...turnBody } = payload;
      const pendingUserText =
        turnBody.narrative?.trim() || turnBody.answer?.answer?.trim() || null;

      setSubmitting(true);
      setSubmitError(null);
      setOptimisticUserMessage(pendingUserText);
      setStreamingAssistantMessage("");

      const postTurn = async (
        allowRetryOn429: boolean,
        networkRetry = 0,
      ): Promise<PublicIntakeTurnResponse> => {
        let res: Response;
        try {
          res = await fetch(`/api/public/intake/${token}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "text/event-stream, application/json",
            },
            body: JSON.stringify({ ...turnBody, stream: true }),
          });
        } catch (fetchError) {
          if (networkRetry < 1) {
            const syncRes = await fetch(`/api/public/intake/${token}`, {
              cache: "no-store",
            }).catch(() => null);
            if (syncRes?.ok) {
              const syncBody = await syncRes.json().catch(() => ({}));
              const syncedMeta = syncBody.meta as IntakeMeta | undefined;
              if (syncedMeta && publicIntakeMetaReflectsPendingTurn(syncedMeta, turnBody)) {
                return turnPayloadFromPublicIntakeMeta(syncedMeta);
              }
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
            return postTurn(allowRetryOn429, networkRetry + 1);
          }
          throw fetchError;
        }

        if (res.status === 429 && allowRetryOn429) {
          const retryAfterRaw = res.headers.get("Retry-After");
          const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
          const waitMs = Number.isFinite(retryAfterSec)
            ? Math.min(Math.max(retryAfterSec, 1), 15) * 1000
            : 2000;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          return postTurn(false, networkRetry);
        }

        const contentType = res.headers.get("content-type") ?? "";
        if (res.ok && contentType.includes("text/event-stream") && res.body) {
          try {
            return await consumeIntakeSseStream<PublicIntakeTurnResponse>(res.body, {
              onDelta: (delta) => {
                setStreamingAssistantMessage((prev) => prev + delta);
              },
              onAssistantDone: (fullAssistantMessage) => {
                setStreamingAssistantMessage(fullAssistantMessage);
                onAssistantDone?.(fullAssistantMessage);
              },
            });
          } catch (streamError) {
            const status =
              streamError && typeof streamError === "object" && "status" in streamError
                ? Number((streamError as { status?: unknown }).status)
                : NaN;
            if (status === 429 && allowRetryOn429) {
              setStreamingAssistantMessage("");
              await new Promise((resolve) => setTimeout(resolve, 2000));
              return postTurn(false, networkRetry);
            }
            // If connection dropped mid-stream, check if the server already saved the turn.
            if (!Number.isFinite(status) && networkRetry < 1) {
              const syncRes = await fetch(`/api/public/intake/${token}`, {
                cache: "no-store",
              }).catch(() => null);
              if (syncRes?.ok) {
                const syncBody = await syncRes.json().catch(() => ({}));
                const syncedMeta = syncBody.meta as IntakeMeta | undefined;
                if (syncedMeta && publicIntakeMetaReflectsPendingTurn(syncedMeta, turnBody)) {
                  return turnPayloadFromPublicIntakeMeta(syncedMeta);
                }
              }
            }
            throw streamError;
          }
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Could not save your answers");
        return data as PublicIntakeTurnResponse;
      };

      try {
        const data = await postTurn(true);
        const resolvedMeta = data.meta;
        if (resolvedMeta) {
          setMeta(resolvedMeta);
          setQuestions(resolvedMeta.pendingQuestions ?? []);
          setComplete(Boolean(resolvedMeta.complete));
          setProgress(resolvedMeta.progress ?? 100);
          setEvidenceNeeds(resolvedMeta.evidenceNeeds ?? []);
          if (Array.isArray(resolvedMeta.transcript)) {
            setTranscript(resolvedMeta.transcript);
          }
        } else {
          setQuestions(data.nextQuestions ?? []);
          setComplete(Boolean(data.complete));
          setProgress((prev) => data.progress ?? (data.complete ? 100 : prev));
          if (data.evidenceRequests?.length) {
            setEvidenceNeeds(data.evidenceRequests);
          }
          if (Array.isArray(data.transcript)) {
            setTranscript(data.transcript);
          }
        }
        return data;
      } catch (e) {
        const message = publicIntakeFetchErrorMessage(e);
        if (errorSurface === "inline") {
          setSubmitError(message);
        } else {
          toast.error(message);
        }
        throw e;
      } finally {
        setOptimisticUserMessage(null);
        setStreamingAssistantMessage("");
        setSubmitting(false);
      }
    },
    [token],
  );

  return {
    meta,
    loading,
    submitting,
    questions,
    complete,
    progress,
    evidenceNeeds,
    unavailable,
    submitError,
    transcript,
    optimisticUserMessage,
    streamingAssistantMessage,
    loadMeta,
    submitTurn,
    setQuestions,
    setComplete,
    setProgress,
  };
}