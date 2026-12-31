"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, CheckCircle2, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import type { IntakeTranscriptEntry } from "@/lib/client-intake/transcript";
import { consumeIntakeSseStream } from "@/lib/client-intake/intake-sse";
import { stickThreadScrollToBottom } from "@/lib/client-intake/stick-thread-scroll";

type IntakeQuestion = {
  id: string;
  prompt: string;
  whyItMatters?: string;
};

type CaseIntakeTurnPayload = {
  complete: boolean;
  nextQuestions?: IntakeQuestion[];
  assistantMessage?: string | null;
  transcript?: IntakeTranscriptEntry[];
};

export function AdaptiveIntakePanel({ caseId }: { caseId: string }) {
  const [draft, setDraft] = useState("");
  const [questions, setQuestions] = useState<IntakeQuestion[]>([]);
  const [transcript, setTranscript] = useState<IntakeTranscriptEntry[]>([]);
  const [optimisticUserText, setOptimisticUserText] = useState<string | null>(null);
  const [streamingAssistant, setStreamingAssistant] = useState("");
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);

  const threadScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/cases/${caseId}/intake`, {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      const pending = (data.session?.pendingQuestions as IntakeQuestion[]) ?? [];
      setQuestions(pending);
      setComplete(data.session?.phase === "complete");
      if (Array.isArray(data.transcript)) {
        setTranscript(data.transcript);
      }
    })();
  }, [caseId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      stickThreadScrollToBottom(threadScrollRef.current, {
        streaming: loading && streamingAssistant.length > 0,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [transcript, optimisticUserText, streamingAssistant, loading]);

  const activeQuestion = questions[0] ?? null;
  const hasUserTurns =
    transcript.some((entry) => entry.role === "user") || Boolean(optimisticUserText);

  const runTurn = async (payload: {
    narrative?: string;
    answer?: { questionId: string; answer: string };
  }) => {
    const displayText = payload.narrative?.trim() || payload.answer?.answer?.trim() || null;
    setLoading(true);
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
      });

      let data: CaseIntakeTurnPayload;
      const contentType = res.headers.get("content-type") ?? "";
      if (res.ok && contentType.includes("text/event-stream") && res.body) {
        data = await consumeIntakeSseStream<CaseIntakeTurnPayload>(res.body, {
          onDelta: (delta) => setStreamingAssistant((prev) => prev + delta),
          onAssistantDone: (full) => setStreamingAssistant(full),
        });
      } else {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Intake failed");
        data = json as CaseIntakeTurnPayload;
      }

      setQuestions(data.nextQuestions ?? []);
      setComplete(Boolean(data.complete));
      if (Array.isArray(data.transcript)) {
        setTranscript(data.transcript);
      }
      if (data.complete) toast.success("Intake interview complete");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Intake failed");
      throw e;
    } finally {
      setOptimisticUserText(null);
      setStreamingAssistant("");
      setLoading(false);
    }
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || loading || complete) return;
    if (!hasUserTurns && !activeQuestion && trimmed.length < 20) {
      toast.message("Add a bit more detail (at least 20 characters) to begin.");
      return;
    }

    const previousDraft = draft;
    setDraft("");

    const payload = activeQuestion
      ? { answer: { questionId: activeQuestion.id, answer: trimmed } }
      : { narrative: trimmed };

    void runTurn(payload).catch(() => {
      setDraft((curr) => (curr.trim() ? curr : previousDraft));
    });
  };

  const showTranscript = transcript.length > 1 || Boolean(optimisticUserText) || loading;

  return (
    <div className="surface-card mb-6 min-w-0 p-4 sm:p-6">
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

      {showTranscript && (
        <div
          ref={threadScrollRef}
          className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl border border-navy-950/10 bg-paper/70 p-3.5"
          aria-live="polite"
        >
          {transcript
            .filter((_, idx) => !(idx === 0 && transcript.length > 1))
            .map((entry, idx) => {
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

      {!complete && (
        <div className="mt-4 space-y-2">
          {activeQuestion &&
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

          <div className="flex items-end gap-2 rounded-xl border border-navy-950/15 bg-white p-2 focus-within:border-navy-950/40">
            <label htmlFor="adaptive-intake-chat" className="sr-only">
              {hasUserTurns ? "Your reply" : "Client story or dispute summary"}
            </label>
            <textarea
              id="adaptive-intake-chat"
              rows={hasUserTurns ? 2 : 3}
              placeholder={
                hasUserTurns
                  ? "Reply to the follow-up question…"
                  : "Describe or paste the client story to start the intake conversation…"
              }
              value={draft}
              disabled={loading}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              className="min-h-[2.25rem] flex-1 resize-y bg-transparent px-2 py-1.5 text-sm leading-relaxed text-navy-950 placeholder:text-ink-400 focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={loading || !draft.trim()}
              onClick={handleSend}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-950 text-white transition-colors hover:bg-navy-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-ink-500">
            Press Enter to send · Shift+Enter for a new line
          </p>
        </div>
      )}

      {complete && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-900/15 bg-emerald-50/70 px-3.5 py-2.5 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-800" />
          <span>Material gaps addressed. Continue building the record below.</span>
        </div>
      )}
    </div>
  );
}
