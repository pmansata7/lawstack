"use client";

import { useEffect, useRef } from "react";
import { Scale } from "lucide-react";
import {
  INTAKE_WELCOME_MESSAGE,
  type IntakeTranscriptEntry,
} from "@/lib/client-intake/transcript";
import type { IntakeQuestion } from "@/components/client-intake/use-public-intake";

function assistantMessageNeedsQuestionCard(
  lastAssistantText: string | undefined,
  activeQuestion: IntakeQuestion | null,
): boolean {
  if (!activeQuestion?.prompt?.trim()) return false;
  if (!lastAssistantText?.trim()) return true;
  const text = lastAssistantText.trim();
  if (text.includes("?") && !/one more question for you below/i.test(text)) {
    return false;
  }
  return true;
}

export function PublicIntakeTranscript({
  entries,
  firmName,
  caseTitle,
  optimisticUserMessage = null,
  streamingAssistantMessage = "",
  submitting = false,
  activeQuestion = null,
  complete = false,
  className = "",
  manageScroll = true,
}: {
  entries: IntakeTranscriptEntry[];
  firmName: string;
  caseTitle?: string | null;
  optimisticUserMessage?: string | null;
  streamingAssistantMessage?: string;
  submitting?: boolean;
  activeQuestion?: IntakeQuestion | null;
  complete?: boolean;
  className?: string;
  /** When false, the parent scroll container sticks to the bottom (main Type/Talk sheet). */
  manageScroll?: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  const openingText = caseTitle
    ? `Hi — I'm helping ${firmName} gather details about ${caseTitle}. In your own words, what happened and what are you hoping to resolve?`
    : `Hi — I'm helping ${firmName} gather the details for your legal team. In your own words, what happened and how can we help?`;

  const displayEntries: IntakeTranscriptEntry[] =
    entries.length === 0
      ? [{ role: "assistant", text: openingText }]
      : entries.map((entry, idx) =>
          idx === 0 &&
          entry.role === "assistant" &&
          entry.text === INTAKE_WELCOME_MESSAGE
            ? { role: "assistant", text: openingText }
            : entry,
        );

  const lastEntry = displayEntries[displayEntries.length - 1];
  const showFallbackQuestion =
    !submitting &&
    !complete &&
    activeQuestion !== null &&
    assistantMessageNeedsQuestionCard(
      lastEntry?.role === "assistant" ? lastEntry.text : undefined,
      activeQuestion,
    );

  useEffect(() => {
    if (!manageScroll) return;
    bottomRef.current?.scrollIntoView({
      behavior:
        submitting && streamingAssistantMessage.length > 0 ? "auto" : "smooth",
      block: "end",
    });
  }, [
    manageScroll,
    displayEntries.length,
    optimisticUserMessage,
    streamingAssistantMessage,
    submitting,
    complete,
  ]);

  return (
    <section
      className={`space-y-4 ${className}`}
      aria-label="Intake conversation"
      aria-live="polite"
    >
      <ol className="space-y-4">
        {displayEntries.map((entry, index) => {
          const isUser = entry.role === "user";
          return (
            <li
              key={`${entry.role}-${index}-${entry.text.slice(0, 24)}`}
              className={`flex ${isUser ? "justify-end" : "items-start gap-3"}`}
            >
              {!isUser && <AssistantAvatar />}
              <div
                className={
                  isUser
                    ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-navy-950 px-4 py-3 text-[15px] leading-relaxed text-white sm:max-w-[78%]"
                    : "max-w-[88%] space-y-1 sm:max-w-[82%]"
                }
              >
                {!isUser && index === 0 && (
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-ink-500">
                    {firmName} Intake
                  </p>
                )}
                {isUser ? (
                  <p className="whitespace-pre-wrap break-words">{entry.text}</p>
                ) : (
                  <div className="rounded-2xl rounded-tl-sm bg-paper px-4 py-3 text-[15px] leading-relaxed text-navy-950 ring-1 ring-navy-950/[0.08]">
                    <p className="whitespace-pre-wrap break-words">{entry.text}</p>
                  </div>
                )}
              </div>
            </li>
          );
        })}

        {optimisticUserMessage && (
          <li className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-navy-950 px-4 py-3 text-[15px] leading-relaxed text-white sm:max-w-[78%]">
              <p className="whitespace-pre-wrap break-words">{optimisticUserMessage}</p>
            </div>
          </li>
        )}

        {submitting && (
          <li
            className="flex items-start gap-3"
            aria-label={
              streamingAssistantMessage
                ? "Receiving reply"
                : "Preparing next response"
            }
          >
            <AssistantAvatar />
            <div className="max-w-[88%] sm:max-w-[82%]">
              <div className="rounded-2xl rounded-tl-sm bg-paper px-4 py-3 text-[15px] leading-relaxed text-navy-950 ring-1 ring-navy-950/[0.08]">
                {streamingAssistantMessage ? (
                  <p className="whitespace-pre-wrap break-words">
                    {streamingAssistantMessage}
                    <span
                      aria-hidden
                      className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-navy-900 align-middle"
                    />
                  </p>
                ) : (
                  <TypingDots />
                )}
              </div>
            </div>
          </li>
        )}

        {showFallbackQuestion && activeQuestion && (
          <li className="flex items-start gap-3">
            <span className="w-8 shrink-0" aria-hidden />
            <div className="max-w-[88%] rounded-xl border border-navy-950/10 bg-surface/70 px-4 py-3 text-sm text-navy-950 sm:max-w-[82%]">
              <p className="font-medium leading-relaxed">{activeQuestion.prompt}</p>
              {activeQuestion.whyItMatters ? (
                <p className="mt-1 text-xs leading-relaxed text-ink-600">
                  {activeQuestion.whyItMatters}
                </p>
              ) : null}
            </div>
          </li>
        )}
      </ol>
      <div ref={bottomRef} aria-hidden />
    </section>
  );
}

function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-950/[0.07] text-navy-950 ring-1 ring-navy-950/[0.08]"
    >
      <Scale className="h-4 w-4" />
    </span>
  );
}

function TypingDots() {
  return (
    <div className="flex h-6 items-center gap-1.5" role="status">
      <span className="sr-only">Thinking…</span>
      <span className="h-2 w-2 animate-bounce rounded-full bg-navy-950/40 [animation-delay:-0.25s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-navy-950/40 [animation-delay:-0.12s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-navy-950/40" />
    </div>
  );
}