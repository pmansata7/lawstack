"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { IntakeTranscriptEntry } from "@/lib/client-intake/transcript";
import { publicIntakeFetchErrorMessage } from "@/lib/client-intake/public-intake-fetch";
import {
  publicIntakeMetaReflectsPendingTurn,
  turnPayloadFromPublicIntakeMeta,
} from "@/lib/client-intake/public-intake-sync";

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
  sttAvailable?: boolean;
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

export function usePublicIntake(token: string) {
  const [meta, setMeta] = useState<IntakeMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [questions, setQuestions] = useState<IntakeQuestion[]>([]);
  const [complete, setComplete] = useState(false);
  const [progress, setProgress] = useState(0);
  const [evidenceNeeds, setEvidenceNeeds] = useState<IntakeMeta["evidenceNeeds"]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<IntakeTranscriptEntry[]>([]);

  const loadMeta = useCallback(async () => {
    const res = await fetch(`/api/public/intake/${token}`);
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
    void (async () => {
      setLoading(true);
      await loadMeta();
      setLoading(false);
    })();
  }, [loadMeta]);

  const submitTurn = useCallback(
    async (payload: {
      narrative?: string;
      answer?: { questionId: string; answer: string };
      fromVoice?: boolean;
      voiceSttPath?: "browser" | "whisper";
      /** Inline banner (Type tab) vs toast (Talk). Defaults to inline only. */
      errorSurface?: "inline" | "toast";
    }) => {
      const { errorSurface = "inline", ...turnBody } = payload;
      setSubmitting(true);
      setSubmitError(null);

      type PublicTurnResponse = {
        complete: boolean;
        nextQuestions?: IntakeQuestion[];
        progress?: number;
        evidenceRequests?: Array<{ title: string; reason: string }>;
        assistantMessage?: string | null;
        spokenMessage?: string | null;
        transcript?: IntakeTranscriptEntry[];
        error?: string;
      };

      const postTurn = async (
        allowRetryOn429: boolean,
        networkRetry = 0,
      ): Promise<PublicTurnResponse> => {
        let res: Response;
        try {
          res = await fetch(`/api/public/intake/${token}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(turnBody),
          });
        } catch (fetchError) {
          if (networkRetry < 1) {
            const syncRes = await fetch(`/api/public/intake/${token}`).catch(() => null);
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
        const data = (await res.json().catch(() => ({}))) as PublicTurnResponse;
        if (!res.ok) throw new Error(data.error ?? "Could not save your answers");
        return data;
      };

      try {
        const data = await postTurn(true);
        setQuestions(data.nextQuestions ?? []);
        setComplete(Boolean(data.complete));
        setProgress(data.progress ?? (data.complete ? 100 : progress));
        if (data.evidenceRequests?.length) {
          setEvidenceNeeds(data.evidenceRequests);
        }
        if (Array.isArray(data.transcript)) {
          setTranscript(data.transcript);
        }
        if (data.complete) {
          await loadMeta();
        }
        return data as {
          complete: boolean;
          nextQuestions: IntakeQuestion[];
          progress: number;
          assistantMessage?: string | null;
          spokenMessage?: string | null;
          transcript?: IntakeTranscriptEntry[];
        };
      } catch (e) {
        const message = publicIntakeFetchErrorMessage(e);
        if (errorSurface === "inline") {
          setSubmitError(message);
        } else {
          toast.error(message);
        }
        throw e;
      } finally {
        setSubmitting(false);
      }
    },
    [token, loadMeta, progress],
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
    loadMeta,
    submitTurn,
    setQuestions,
    setComplete,
    setProgress,
  };
}