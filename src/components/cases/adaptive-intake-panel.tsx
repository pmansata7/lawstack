"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, CheckCircle2, MessageSquare, Square } from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import {
  visibleTranscriptEntries,
  type IntakeTranscriptEntry,
} from "@/lib/client-intake/transcript";
import { consumeIntakeSseStream } from "@/lib/client-intake/intake-sse";
import { stickThreadScrollToBottom } from "@/lib/client-intake/stick-thread-scroll";

type IntakeQuestion = {
  id: string;
  prompt: string;
  whyItMatters?: string;
};

type CaseIntakeTurnPayload = {
  complete: boolean;
  progress?: number;
  nextQuestions?: IntakeQuestion[];
  assistantMessage?: string | null;
  transcript?: IntakeTranscriptEntry[];
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function AdaptiveIntakePanel({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [questions, setQuestions] = useState<IntakeQuestion[]>([]);
  const [transcript, setTranscript] = useState<IntakeTranscriptEntry[]>([]);
  const [optimisticUserText, setOptimisticUserText] = useState<string | null>(null);
  const [streamingAssistant, setStreamingAssistant] = useState("");
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [addingFollowUp, setAddingFollowUp] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const threadScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeTurnAbortRef = useRef<AbortController | null>(null);
  const activeTurnIdRef = useRef(0);
  const sendSeqRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch(`/api/cases/${caseId}/intake`, {
          credentials: "same-origin",
          headers,
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const pending = (data.session?.pendingQuestions as IntakeQuestion[]) ?? [];
        const isComplete = data.session?.phase === "complete";
        setQuestions(pending);
        setComplete(isComplete);
        if (typeof data.progress === "number") {
          setProgress(data.progress);
        } else if (isComplete) {
          setProgress(100);
        }
        if (Array.isArray(data.transcript)) {
          setTranscript(data.transcript);
        }
      } catch {
        // Ignore abort / transient initial load failures.
      }
    })();
    return () => {
      controller.abort();
      activeTurnAbortRef.current?.abort();
      activeTurnAbortRef.current = null;
    };
  }, [caseId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      stickThreadScrollToBottom(threadScrollRef.current, {
        streaming: loading && streamingAssistant.length > 0,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [transcript, optimisticUserText, streamingAssistant, loading]);

  const cancelTurn = useCallback((options?: { showStoppedHint?: boolean }) => {
    activeTurnIdRef.current += 1;
    activeTurnAbortRef.current?.abort();
    activeTurnAbortRef.current = null;
    setOptimisticUserText(null);
    setStreamingAssistant("");
    setLoading(false);
    setErrorBanner(null);
    if (options?.showStoppedHint) {
      setStatusHint("Response stopped — edit your message or send a new reply.");
      textareaRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!loading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancelTurn({ showStoppedHint: true });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelTurn, loading]);

  const activeQuestion = questions[0] ?? null;
  const hasPersistedUserTurns = transcript.some((entry) => entry.role === "user");
  const hasUserTurns = hasPersistedUserTurns || Boolean(optimisticUserText);

  const runTurn = async (payload: {
    narrative?: string;
    answer?: { questionId: string; answer: string };
  }) => {
    const displayText = payload.narrative?.trim() || payload.answer?.answer?.trim() || null;

    activeTurnAbortRef.current?.abort();
    const controller = new AbortController();
    activeTurnAbortRef.current = controller;
    const turnId = activeTurnIdRef.current + 1;
    activeTurnIdRef.current = turnId;

    setLoading(true);
    setErrorBanner(null);
    setStatusHint(null);
    setOptimisticUserText(displayText);
    setStreamingAssistant("");

    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/cases/${caseId}/intake`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          ...headers,
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({ ...payload, stream: true }),
        signal: controller.signal,
      });

      let data: CaseIntakeTurnPayload;
      const contentType = res.headers.get("content-type") ?? "";
      if (res.ok && contentType.includes("text/event-stream") && res.body) {
        data = await consumeIntakeSseStream<CaseIntakeTurnPayload>(res.body, {
          signal: controller.signal,
          onDelta: (delta) => {
            if (activeTurnIdRef.current !== turnId) return;
            setStreamingAssistant((prev) => prev + delta);
          },
          onAssistantDone: (full) => {
            if (activeTurnIdRef.current !== turnId) return;
            setStreamingAssistant(full);
          },
        });
      } else {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Intake failed");
        data = json as CaseIntakeTurnPayload;
      }

      if (activeTurnIdRef.current !== turnId || controller.signal.aborted) {
        const abortErr = new Error("Turn interrupted.");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      setQuestions(data.nextQuestions ?? []);
      setComplete(Boolean(data.complete));
      if (typeof data.progress === "number") {
        setProgress(data.progress);
      } else if (data.complete) {
        setProgress(100);
      }
      if (Array.isArray(data.transcript)) {
        setTranscript(data.transcript);
      }
      if (data.complete) {
        setAddingFollowUp(false);
        toast.success("Intake interview complete");
      }
      // Refresh server components so extracted facts and timeline items appear below immediately.
      router.refresh();
    } catch (e) {
      if (controller.signal.aborted || isAbortError(e)) {
        throw e;
      }
      const message = e instanceof Error ? e.message : "Intake failed";
      setErrorBanner(message);
      toast.error(message);
      throw e;
    } finally {
      if (activeTurnIdRef.current === turnId) {
        if (activeTurnAbortRef.current === controller) {
          activeTurnAbortRef.current = null;
        }
        setOptimisticUserText(null);
        setStreamingAssistant("");
        setLoading(false);
      }
    }
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || (complete && !addingFollowUp)) return;
    if (!hasPersistedUserTurns && !activeQuestion && trimmed.length < 20) {
      setStatusHint("Add a bit more detail (at least 20 characters) to begin.");
      return;
    }

    const seq = sendSeqRef.current + 1;
    sendSeqRef.current = seq;
    if (loading) {
      cancelTurn();
    }

    setStatusHint(null);
    setErrorBanner(null);
    const previousDraft = draft;
    setDraft("");

    const payload = activeQuestion
      ? { answer: { questionId: activeQuestion.id, answer: trimmed } }
      : { narrative: trimmed };

    void runTurn(payload).catch(() => {
      if (sendSeqRef.current === seq) {
        setDraft((curr) => (curr.trim() ? curr : previousDraft));
      }
    });
  };

  const displayTranscript = visibleTranscriptEntries(transcript);
  const showTranscript =
    displayTranscript.length > 0 || Boolean(optimisticUserText) || loading;
  const showComposer = !complete || addingFollowUp;
  const displayProgress = complete ? 100 : progress;

  return (
    <div className="surface-card mb-6 min-w-0 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-heading text-base font-semibold tracking-[-0.02em] text-navy-950 sm:text-lg">
              Adaptive intake interview
            </h2>
            <p className="text-xs text-ink-600">
              Conversational fact-finding for dates, jurisdiction, damages, and evidence.
            </p>
          </div>
        </div>
        {(hasUserTurns || complete || displayProgress > 0) && (
          <span
            className="shrink-0 rounded-full bg-navy-950/[0.06] px-2.5 py-1 text-xs font-semibold tabular-nums text-navy-950"
            aria-label={`Intake progress ${displayProgress} percent`}
          >
            {complete ? "Complete" : `${displayProgress}%`}
          </span>
        )}
      </div>

      {(hasUserTurns || complete || displayProgress > 0) && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-navy-950/10">
          <div
            className="h-full bg-navy-950 transition-[width] duration-300 ease-out"
            style={{ width: `${displayProgress}%` }}
          />
        </div>
      )}

      {showTranscript && (
        <div
          ref={threadScrollRef}
          className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl border border-navy-950/10 bg-paper/70 p-3.5"
          aria-live="polite"
        >
          {displayTranscript.map((entry, idx) => {
            const isUser = entry.role === "user";
            return (
              <div
                key={`${entry.role}-${idx}-${entry.text.slice(0, 20)}`}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={
                    isUser
                      ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-navy-950 px-3.5 py-2.5 text-sm leading-relaxed text-white"
                      : "max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm leading-relaxed text-navy-950 ring-1 ring-navy-950/[0.08]"
                  }
                >
                  <p className="whitespace-pre-wrap break-words">{entry.text}</p>
                </div>
              </div>
            );
          })}

          {optimisticUserText && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-navy-950 px-3.5 py-2.5 text-sm leading-relaxed text-white">
                <p className="whitespace-pre-wrap break-words">{optimisticUserText}</p>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm leading-relaxed text-navy-950 ring-1 ring-navy-950/[0.08]">
                {streamingAssistant ? (
                  <p className="whitespace-pre-wrap break-words">
                    {streamingAssistant}
                    <span
                      aria-hidden
                      className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-navy-900 align-middle"
                    />
                  </p>
                ) : (
                  <div className="flex h-5 items-center gap-1.5">
                    <span className="sr-only">Thinking…</span>
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-950/40 [animation-delay:-0.25s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-950/40 [animation-delay:-0.12s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-950/40" />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {complete && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-900/15 bg-emerald-50/70 px-3.5 py-2.5 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-800" />
            <span>Material gaps addressed. Continue building the record below.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAddingFollowUp((prev) => !prev);
              setTimeout(() => textareaRef.current?.focus(), 0);
            }}
            className="text-xs font-medium text-emerald-950 underline underline-offset-2 hover:text-navy-950"
          >
            {addingFollowUp ? "Hide composer" : "Add follow-up or correction"}
          </button>
        </div>
      )}

      {showComposer && (
        <div className="mt-4 space-y-2">
          {!complete &&
            activeQuestion &&
            !loading &&
            (() => {
              const lastEntry = transcript[transcript.length - 1];
              const lastAssistant =
                lastEntry?.role === "assistant" ? lastEntry.text.trim() : "";
              const alreadyAskedInThread =
                lastAssistant.includes("?") &&
                !/one more question for you below/i.test(lastAssistant);
              if (alreadyAskedInThread) return null;
              return (
                <div className="rounded-lg bg-surface/80 px-3 py-2 text-xs text-ink-700">
                  <span className="font-medium text-navy-950">Current focus: </span>
                  {activeQuestion.prompt}
                  {activeQuestion.whyItMatters ? (
                    <span className="mt-0.5 block text-ink-500">
                      {activeQuestion.whyItMatters}
                    </span>
                  ) : null}
                </div>
              );
            })()}

          {(errorBanner || statusHint) && (
            <p
              role="alert"
              className={`text-xs ${errorBanner ? "text-red-700" : "text-ink-600"}`}
            >
              {errorBanner ?? statusHint}
            </p>
          )}

          <div className="flex items-end gap-2 rounded-xl border border-navy-950/15 bg-white p-2 focus-within:border-navy-950/40">
            <label htmlFor="adaptive-intake-chat" className="sr-only">
              {hasUserTurns ? "Your reply" : "Client story or dispute summary"}
            </label>
            <textarea
              ref={textareaRef}
              id="adaptive-intake-chat"
              rows={hasUserTurns ? 2 : 3}
              placeholder={
                loading
                  ? "Type to interrupt or follow up…"
                  : complete
                    ? "Share a correction or additional fact for the record…"
                    : hasUserTurns
                      ? "Reply to the follow-up question…"
                      : "Describe or paste the client story to start the intake conversation…"
              }
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (statusHint && (hasPersistedUserTurns || e.target.value.trim().length >= 20)) {
                  setStatusHint(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape" && loading) {
                  e.preventDefault();
                  cancelTurn({ showStoppedHint: true });
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              className="min-h-[2.25rem] flex-1 resize-y bg-transparent px-2 py-1.5 text-sm leading-relaxed text-navy-950 placeholder:text-ink-400 focus:outline-none"
            />
            <div className="flex shrink-0 items-center gap-1">
              {loading ? (
                <>
                  <button
                    type="button"
                    onClick={() => cancelTurn({ showStoppedHint: true })}
                    title="Stop response (Esc)"
                    aria-label="Stop response"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-navy-950/15 bg-paper text-navy-950 transition-colors hover:bg-navy-950/[0.08]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                  {draft.trim() ? (
                    <button
                      type="button"
                      onClick={handleSend}
                      title="Interrupt and send"
                      aria-label="Interrupt and send message"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-950 text-white transition-colors hover:bg-navy-900"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  disabled={!draft.trim()}
                  onClick={handleSend}
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-950 text-white transition-colors hover:bg-navy-900 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <p className="text-[11px] text-ink-500">
            {loading
              ? "Press Esc to stop · Type and press Enter to interrupt"
              : "Press Enter to send · Shift+Enter for a new line"}
          </p>
        </div>
      )}
    </div>
  );
}
