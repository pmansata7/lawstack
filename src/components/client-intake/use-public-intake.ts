"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { IntakeTranscriptEntry } from "@/lib/client-intake/transcript";
import { publicIntakeFetchErrorMessage } from "@/lib/client-intake/public-intake-fetch";
import { intakeAccessFetch } from "@/lib/client-intake/intake-access-client";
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
  sttAvailable?: boolean;
};

export type IntakeUploadedDocument = {
  id: string;
  title: string;
  createdAt?: string;
};

export type IntakeMeta = {
  firmName: string;
  caseTitle: string | null;
  intakeKind?: "CLIENT" | "CO_CLIENT" | "WITNESS" | "OPPOSING_PARTY" | "EXPERT" | "OTHER";
  source?: "LAWYER" | "FIRM_PORTAL";
  expiresAt?: string | null;
  documentUploadEnabled?: boolean;
  label: string | null;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  contactComplete?: boolean;
  complete: boolean;
  completedAt?: string | null;
  uploadedDocuments?: IntakeUploadedDocument[];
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
  error?: string;
  code?: string;
};

export type UsePublicIntakeOptions = {
  initialMeta?: IntakeMeta | null;
  initialUnavailable?: boolean;
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function usePublicIntake(token: string, options?: UsePublicIntakeOptions) {
  const hasServerState =
    options?.initialMeta !== undefined || Boolean(options?.initialUnavailable);
  const initialMeta = options?.initialMeta ?? null;

  const [meta, setMeta] = useState<IntakeMeta | null>(initialMeta);
  const [loading, setLoading] = useState(!hasServerState);
  const [submitting, setSubmitting] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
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

  const activeTurnAbortRef = useRef<AbortController | null>(null);
  const activeTurnIdRef = useRef(0);
  const stateVersionRef = useRef(0);

  const loadMeta = useCallback(
    async (loadOptions?: { background?: boolean }) => {
      const requestVersion = stateVersionRef.current;
      try {
        const res = await intakeAccessFetch(token, `/api/public/intake/${token}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!loadOptions?.background || res.status === 404 || res.status === 410) {
            setUnavailable(true);
          }
          return;
        }
        const data = await res.json();
        const m = data.meta as IntakeMeta;
        if (stateVersionRef.current !== requestVersion) {
          // A newer turn ran while this background refresh was in flight; only merge
          // non-conversational upload metadata so we never clobber fresh turn state.
          setMeta((prev) =>
            prev
              ? {
                  ...prev,
                  uploadedDocuments: m.uploadedDocuments ?? prev.uploadedDocuments,
                  documentUploadEnabled: m.documentUploadEnabled ?? prev.documentUploadEnabled,
                }
              : m,
          );
          return;
        }
        setMeta(m);
        setQuestions(m.pendingQuestions ?? []);
        setComplete(m.complete);
        setProgress(m.progress ?? 0);
        setEvidenceNeeds(m.evidenceNeeds ?? []);
        setTranscript(m.transcript ?? []);
        setUnavailable(false);
      } catch {
        if (!loadOptions?.background) {
          setUnavailable(true);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    if (hasServerState) return;
    void (async () => {
      setLoading(true);
      await loadMeta();
      setLoading(false);
    })();
  }, [hasServerState, loadMeta]);

  useEffect(() => {
    return () => {
      activeTurnAbortRef.current?.abort();
      activeTurnAbortRef.current = null;
    };
  }, []);

  const cancelTurn = useCallback(() => {
    activeTurnIdRef.current += 1;
    stateVersionRef.current += 1;
    activeTurnAbortRef.current?.abort();
    activeTurnAbortRef.current = null;
    setOptimisticUserMessage(null);
    setStreamingAssistantMessage("");
    setSubmitting(false);
    setSubmitError(null);
  }, []);

  const saveContact = useCallback(
    async (contact: { name: string; email: string; phone: string }) => {
      setSavingContact(true);
      setSubmitError(null);
      try {
        const res = await intakeAccessFetch(token, `/api/public/intake/${token}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(contact),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          fieldErrors?: Partial<Record<"name" | "email" | "phone", string>>;
          meta?: IntakeMeta;
        };
        if (!res.ok) {
          return {
            ok: false as const,
            error: data.error ?? "Could not save your contact details.",
            fieldErrors: data.fieldErrors,
          };
        }
        if (data.meta) {
          setMeta(data.meta);
          setQuestions(data.meta.pendingQuestions ?? []);
          setComplete(Boolean(data.meta.complete));
          setProgress(data.meta.progress ?? 0);
          setEvidenceNeeds(data.meta.evidenceNeeds ?? []);
          if (Array.isArray(data.meta.transcript)) {
            setTranscript(data.meta.transcript);
          }
        } else {
          setMeta((prev) =>
            prev
              ? {
                  ...prev,
                  clientName: contact.name,
                  clientEmail: contact.email,
                  clientPhone: contact.phone,
                  label: prev.label ?? contact.name,
                  contactComplete: true,
                }
              : prev,
          );
        }
        return { ok: true as const };
      } catch (e) {
        return {
          ok: false as const,
          error: publicIntakeFetchErrorMessage(e),
        };
      } finally {
        setSavingContact(false);
      }
    },
    [token],
  );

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

      activeTurnAbortRef.current?.abort();
      const abortController = new AbortController();
      activeTurnAbortRef.current = abortController;
      const turnId = activeTurnIdRef.current + 1;
      activeTurnIdRef.current = turnId;
      stateVersionRef.current += 1;
      const signal = abortController.signal;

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
          res = await intakeAccessFetch(token, `/api/public/intake/${token}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "text/event-stream, application/json",
            },
            body: JSON.stringify({ ...turnBody, stream: true }),
            signal,
          });
        } catch (fetchError) {
          if (signal.aborted || isAbortError(fetchError)) {
            throw fetchError;
          }
          if (networkRetry < 1) {
            const syncRes = await intakeAccessFetch(token, `/api/public/intake/${token}`, {
              cache: "no-store",
              signal,
            }).catch(() => null);
            if (syncRes?.ok) {
              const syncBody = await syncRes.json().catch(() => ({}));
              const syncedMeta = syncBody.meta as IntakeMeta | undefined;
              if (syncedMeta && publicIntakeMetaReflectsPendingTurn(syncedMeta, turnBody)) {
                return turnPayloadFromPublicIntakeMeta(syncedMeta);
              }
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
            if (signal.aborted) throw fetchError;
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
          if (signal.aborted) {
            const abortErr = new Error("Turn interrupted.");
            abortErr.name = "AbortError";
            throw abortErr;
          }
          return postTurn(false, networkRetry);
        }

        const contentType = res.headers.get("content-type") ?? "";
        if (res.ok && contentType.includes("text/event-stream") && res.body) {
          try {
            return await consumeIntakeSseStream<PublicIntakeTurnResponse>(res.body, {
              signal,
              onDelta: (delta) => {
                if (activeTurnIdRef.current !== turnId) return;
                setStreamingAssistantMessage((prev) => prev + delta);
              },
              onAssistantDone: (fullAssistantMessage) => {
                if (activeTurnIdRef.current !== turnId) return;
                setStreamingAssistantMessage(fullAssistantMessage);
                onAssistantDone?.(fullAssistantMessage);
              },
            });
          } catch (streamError) {
            if (signal.aborted || isAbortError(streamError)) {
              throw streamError;
            }
            const status =
              streamError && typeof streamError === "object" && "status" in streamError
                ? Number((streamError as { status?: unknown }).status)
                : NaN;
            if (status === 429 && allowRetryOn429) {
              setStreamingAssistantMessage("");
              await new Promise((resolve) => setTimeout(resolve, 2000));
              if (signal.aborted) throw streamError;
              return postTurn(false, networkRetry);
            }
            if (!Number.isFinite(status) && networkRetry < 1) {
              const syncRes = await intakeAccessFetch(token, `/api/public/intake/${token}`, {
                cache: "no-store",
                signal,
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

        const data = (await res.json().catch(() => ({}))) as PublicIntakeTurnResponse;
        if (!res.ok) {
          if (data.code === "CONTACT_REQUIRED") {
            setMeta((prev) => (prev ? { ...prev, contactComplete: false } : prev));
          }
          throw new Error(data.error ?? "Could not save your answers");
        }
        return data;
      };

      try {
        const data = await postTurn(true);
        if (activeTurnIdRef.current !== turnId || signal.aborted) {
          const abortErr = new Error("Turn interrupted.");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        stateVersionRef.current += 1;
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
          const nextQuestions = data.nextQuestions ?? [];
          const nextComplete = Boolean(data.complete);
          setQuestions(nextQuestions);
          setComplete(nextComplete);
          setProgress((prev) => data.progress ?? (nextComplete ? 100 : prev));
          if (data.evidenceRequests?.length) {
            setEvidenceNeeds(data.evidenceRequests);
          }
          if (Array.isArray(data.transcript)) {
            setTranscript(data.transcript);
          }
          setMeta((prev) =>
            prev
              ? {
                  ...prev,
                  pendingQuestions: nextQuestions,
                  complete: nextComplete,
                  progress: data.progress ?? (nextComplete ? 100 : prev.progress),
                  ...(data.evidenceRequests?.length
                    ? { evidenceNeeds: data.evidenceRequests }
                    : {}),
                  ...(Array.isArray(data.transcript)
                    ? { transcript: data.transcript }
                    : {}),
                }
              : prev,
          );
        }
        return data;
      } catch (e) {
        if (signal.aborted || isAbortError(e)) {
          throw e;
        }
        const message = publicIntakeFetchErrorMessage(e);
        if (errorSurface === "inline") {
          setSubmitError(message);
        } else {
          toast.error(message);
        }
        throw e;
      } finally {
        if (activeTurnIdRef.current === turnId) {
          if (activeTurnAbortRef.current === abortController) {
            activeTurnAbortRef.current = null;
          }
          setOptimisticUserMessage(null);
          setStreamingAssistantMessage("");
          setSubmitting(false);
        }
      }
    },
    [token],
  );

  return {
    meta,
    loading,
    submitting,
    savingContact,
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
    saveContact,
    submitTurn,
    cancelTurn,
    setQuestions,
    setComplete,
    setProgress,
  };
}