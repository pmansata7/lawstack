"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Lock,
  Mic,
  Paperclip,
  PenLine,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import {
  usePublicIntake,
  type IntakeMeta,
} from "@/components/client-intake/use-public-intake";
import { PublicIntakeVoicePanel } from "@/components/client-intake/public-intake-voice-panel";
import { PublicIntakeEvidenceUpload } from "@/components/client-intake/public-intake-evidence-upload";
import { PublicIntakeTranscript } from "@/components/client-intake/public-intake-transcript";
import { unlockIntakeAudioFromGesture } from "@/lib/client-intake/intake-audio-unlock";
import {
  markIntakeTalkFromUserGesture,
  startIntakeListenIfGestured,
} from "@/lib/client-intake/intake-talk-gesture";

type IntakeMode = "type" | "talk";

export type PublicIntakeFlowProps = {
  token: string;
  initialMeta?: IntakeMeta | null;
  initialUnavailable?: boolean;
};

const STARTER_TOPICS = [
  "What happened and roughly when",
  "Who was involved",
  "What outcome you're hoping for",
] as const;

export function PublicIntakeFlow({
  token,
  initialMeta,
  initialUnavailable = false,
}: PublicIntakeFlowProps) {
  const {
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
    submitTurn,
  } = usePublicIntake(token, { initialMeta, initialUnavailable });

  const [mode, setMode] = useState<IntakeMode>("type");
  const [draft, setDraft] = useState("");
  const [localHint, setLocalHint] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [draft, adjustTextareaHeight]);

  // Refocus the composer cleanly after each assistant turn finishes in Type mode.
  useEffect(() => {
    if (!submitting && !complete && mode === "type") {
      textareaRef.current?.focus();
    }
  }, [submitting, complete, mode]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-paper px-6">
        <Loader2 className="h-6 w-6 animate-spin text-navy-900" />
        <p className="text-sm text-ink-600">Loading your intake conversation…</p>
      </div>
    );
  }

  if (unavailable || !meta) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="font-heading text-2xl font-semibold text-navy-950">Link unavailable</h1>
        <p className="mt-3 text-sm text-ink-600">
          This intake link may have expired or been revoked. Contact your attorney for a new link.
        </p>
      </div>
    );
  }

  if (meta.intakeAvailable === false && !meta.complete) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="font-heading text-2xl font-semibold text-navy-950">Intake unavailable</h1>
        <p className="mt-3 text-sm text-ink-600">
          Intake is temporarily unavailable. Please contact {meta.firmName} directly.
        </p>
      </div>
    );
  }

  const hasUserTurns =
    transcript.some((entry) => entry.role === "user") || Boolean(optimisticUserMessage);
  const activeQuestion = questions[0] ?? null;
  const isFirstTurn = !hasUserTurns && questions.length === 0;
  const displayProgress = complete ? 100 : progress;

  const switchToTalk = () => {
    unlockIntakeAudioFromGesture();
    markIntakeTalkFromUserGesture();
    flushSync(() => setMode("talk"));
    startIntakeListenIfGestured();
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || submitting || complete) return;

    if (isFirstTurn && trimmed.length < 20) {
      setLocalHint("Add a sentence or two (at least 20 characters) so we have enough context.");
      return;
    }

    setLocalHint(null);
    const previousDraft = draft;
    setDraft("");

    const turnPromise =
      activeQuestion
        ? submitTurn({ answer: { questionId: activeQuestion.id, answer: trimmed } })
        : submitTurn({ narrative: trimmed });

    void turnPromise.catch(() => {
      // Restore draft on failure so the client never loses their message.
      setDraft((current) => (current.trim() ? current : previousDraft));
    });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper pb-[env(safe-area-inset-bottom)]">
      {/* Compact sticky header with integrated progress */}
      <header className="sticky top-0 z-20 border-b border-navy-950/8 bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Logo />
            <span className="h-4 w-px shrink-0 bg-navy-950/12" aria-hidden />
            <span
              className="truncate text-sm font-semibold text-navy-950"
              title={meta.firmName}
            >
              {meta.firmName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-navy-950/[0.06] px-2.5 py-1 text-xs font-medium tabular-nums text-navy-950"
              aria-label={`Intake progress ${displayProgress} percent`}
            >
              <span>{complete ? "Complete" : `${displayProgress}%`}</span>
            </span>
            <button
              type="button"
              onClick={() => setInfoOpen((open) => !open)}
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-600 transition-colors hover:bg-navy-950/[0.05] hover:text-navy-950"
              aria-expanded={infoOpen}
              aria-controls="intake-how-it-works"
            >
              <Info className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">How it works</span>
              {infoOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          </div>
        </div>

        {/* Hairline progress bar */}
        <div className="h-0.5 w-full bg-navy-950/8">
          <div
            className="h-full bg-navy-950 transition-[width] duration-300 ease-out"
            style={{ width: `${displayProgress}%` }}
          />
        </div>

        {infoOpen && (
          <div
            id="intake-how-it-works"
            className="border-t border-navy-950/8 bg-white/95 px-4 py-4 sm:px-6"
          >
            <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5 text-xs leading-relaxed text-ink-600">
                <p className="font-semibold text-navy-950">
                  Private intake for {meta.firmName}
                </p>
                <p>
                  Share what happened in your own words by typing or talking. We ask brief
                  follow-up questions one at a time so your legal team receives an organized
                  summary—never shared with third-party lead brokers.
                </p>
                <p className="flex items-center gap-1.5 text-ink-500">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden />
                  Encrypted in transit. Not legal advice; your attorneys review everything you share.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                className="self-start rounded-lg p-1.5 text-ink-500 hover:bg-navy-950/5 hover:text-navy-950"
                aria-label="Close overview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main conversation stream */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-6 pt-5 sm:px-6 sm:pt-7">
        {(meta.caseTitle || meta.label) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-navy-950/8 pb-3 text-xs text-ink-600">
            <div className="flex flex-wrap items-center gap-2">
              {meta.caseTitle && (
                <span className="font-medium text-navy-950">{meta.caseTitle}</span>
              )}
              {meta.label && <span>For {meta.label}</span>}
            </div>
            <span className="inline-flex items-center gap-1 text-ink-500">
              <Lock className="h-3 w-3" aria-hidden />
              Confidential
            </span>
          </div>
        )}

        <PublicIntakeTranscript
          entries={transcript}
          firmName={meta.firmName}
          caseTitle={meta.caseTitle}
          optimisticUserMessage={optimisticUserMessage}
          streamingAssistantMessage={streamingAssistantMessage}
          submitting={submitting}
          activeQuestion={activeQuestion}
          complete={complete}
        />

        {/* Gentle inspiration pills before the first turn */}
        {isFirstTurn && !submitting && !complete && (
          <div className="mt-4 pl-11">
            <p className="text-xs font-medium text-ink-500">Helpful details to mention:</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STARTER_TOPICS.map((topic) => (
                <span
                  key={topic}
                  className="rounded-full border border-navy-950/10 bg-white/80 px-3 py-1 text-xs text-ink-700"
                >
                  {topic}
                </span>
              ))}
            </div>
          </div>
        )}

        {complete && (
          <CompleteCard
            evidenceNeeds={evidenceNeeds}
            documentUploadEnabled={Boolean(meta.documentUploadEnabled)}
            token={token}
          />
        )}
      </main>

      {/* Pinned conversational composer */}
      {!complete && (
        <div className="sticky bottom-0 z-10 border-t border-navy-950/10 bg-paper/95 backdrop-blur-md">
          <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6 sm:py-3.5">
            {/* Compact toolbar: Type/Talk switcher + optional upload button */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex rounded-full border border-navy-950/10 bg-white p-0.5"
                role="tablist"
                aria-label="Intake input mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "type"}
                  aria-controls="intake-type-panel"
                  onClick={() => setMode("type")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    mode === "type"
                      ? "bg-navy-950 text-white"
                      : "text-ink-600 hover:text-navy-950"
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden />
                  Type
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "talk"}
                  aria-controls="intake-talk-panel"
                  onClick={switchToTalk}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    mode === "talk"
                      ? "bg-navy-950 text-white"
                      : "text-ink-600 hover:text-navy-950"
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden />
                  Talk
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeQuestion?.whyItMatters && mode === "type" && (
                  <p className="hidden max-w-md truncate text-xs text-ink-500 sm:block" title={activeQuestion.whyItMatters}>
                    {activeQuestion.whyItMatters}
                  </p>
                )}
                {meta.documentUploadEnabled && (
                  <button
                    type="button"
                    onClick={() => setUploadOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      uploadOpen
                        ? "border-navy-950 bg-navy-950 text-white"
                        : "border-navy-950/12 bg-white text-ink-700 hover:bg-navy-950/[0.04]"
                    }`}
                    aria-expanded={uploadOpen}
                  >
                    <Paperclip className="h-3.5 w-3.5" aria-hidden />
                    Attach files
                  </button>
                )}
              </div>
            </div>

            {meta.documentUploadEnabled && uploadOpen && (
              <div className="mb-3 rounded-2xl border border-navy-950/12 bg-white p-4">
                <PublicIntakeEvidenceUpload token={token} />
              </div>
            )}

            {mode === "talk" ? (
              <div id="intake-talk-panel" role="tabpanel" aria-label="Talk intake">
                <PublicIntakeVoicePanel
                  token={token}
                  meta={meta}
                  questions={questions}
                  complete={complete}
                  submitting={submitting}
                  onSubmitTurn={submitTurn}
                />
              </div>
            ) : (
              <div id="intake-type-panel" role="tabpanel" aria-label="Type intake">
                {(localHint || submitError) && (
                  <p
                    role="alert"
                    className={`mb-2 text-xs ${submitError ? "text-red-700" : "text-ink-600"}`}
                  >
                    {submitError ?? localHint}
                  </p>
                )}

                <div className="flex items-end gap-2 rounded-2xl border border-navy-950/15 bg-white p-2 shadow-[0_1px_2px_rgba(19,43,86,0.04)] transition-colors focus-within:border-navy-950/40">
                  <label htmlFor="intake-chat-input" className="sr-only">
                    {isFirstTurn ? "Tell us what happened" : "Your reply"}
                  </label>
                  <textarea
                    ref={textareaRef}
                    id="intake-chat-input"
                    rows={isFirstTurn ? 2 : 1}
                    placeholder={
                      isFirstTurn
                        ? "Tell us what happened in your own words…"
                        : "Type your reply…"
                    }
                    value={draft}
                    disabled={submitting}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (localHint && e.target.value.trim().length >= 20) {
                        setLocalHint(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    className="max-h-42 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-navy-950 placeholder:text-ink-400 focus:outline-none disabled:opacity-60"
                  />
                  <div className="flex shrink-0 items-center gap-1 pb-0.5 pr-0.5">
                    <button
                      type="button"
                      onClick={switchToTalk}
                      disabled={submitting}
                      title="Switch to voice conversation"
                      aria-label="Switch to voice conversation"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-500 transition-colors hover:bg-navy-950/[0.06] hover:text-navy-950 disabled:opacity-40"
                    >
                      <Mic className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={submitting || !draft.trim()}
                      aria-label="Send message"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-950 text-white transition-colors hover:bg-navy-900 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowUp className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-ink-500">
                  <span>Press Enter to send · Shift+Enter for a new line</span>
                  <span className="hidden sm:inline">Shared only with {meta.firmName}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CompleteCard({
  evidenceNeeds,
  documentUploadEnabled,
  token,
}: {
  evidenceNeeds: Array<{ title: string; reason: string }>;
  documentUploadEnabled: boolean;
  token: string;
}) {
  return (
    <div className="mt-6 rounded-2xl border border-emerald-900/15 bg-emerald-50/80 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" />
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold text-emerald-950 sm:text-lg">
            Thank you — we have what we need for now
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-emerald-900/90">
            Your legal team will review your conversation and reach out if anything else is needed.
          </p>
          {evidenceNeeds.length > 0 && (
            <div className="mt-5">
              <p className="text-sm font-semibold text-emerald-950">
                Documents to gather (if you have them)
              </p>
              <ul className="mt-2.5 space-y-2">
                {evidenceNeeds.map((item) => (
                  <li
                    key={item.title}
                    className="rounded-xl border border-emerald-900/10 bg-white/75 px-3.5 py-2.5 text-sm text-ink-800"
                  >
                    <span className="font-medium text-navy-950">{item.title}</span>
                    {item.reason && (
                      <span className="mt-0.5 block text-xs text-ink-600">{item.reason}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {documentUploadEnabled && (
            <PublicIntakeEvidenceUpload
              token={token}
              variant="complete"
              className="mt-5"
            />
          )}
        </div>
      </div>
    </div>
  );
}