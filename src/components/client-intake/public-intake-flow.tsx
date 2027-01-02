"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Lock,
  Mic,
  Paperclip,
  PenLine,
  PlusCircle,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import {
  usePublicIntake,
  type IntakeMeta,
  type IntakeUploadedDocument,
} from "@/components/client-intake/use-public-intake";
import { PublicIntakeVoicePanel } from "@/components/client-intake/public-intake-voice-panel";
import { PublicIntakeEvidenceUpload } from "@/components/client-intake/public-intake-evidence-upload";
import { PublicIntakeTranscript } from "@/components/client-intake/public-intake-transcript";
import { PublicIntakeIntroPanel } from "@/components/client-intake/public-intake-intro-panel";
import { PublicIntakeChrome } from "@/components/client-intake/public-intake-chrome";
import { PublicIntakeContactForm } from "@/components/client-intake/public-intake-contact-form";
import { Button } from "@/components/ui/button";
import { unlockIntakeAudioFromGesture } from "@/lib/client-intake/intake-audio-unlock";
import { intakeKindLabel } from "@/lib/client-intake/intake-kind";
import {
  markIntakeTalkFromUserGesture,
  startIntakeListenIfGestured,
} from "@/lib/client-intake/intake-talk-gesture";
import { stickThreadScrollToBottom } from "@/lib/client-intake/stick-thread-scroll";

type IntakeMode = "type" | "talk";

export type PublicIntakeFlowProps = {
  token: string;
  initialMeta?: IntakeMeta | null;
  initialUnavailable?: boolean;
  /** Set when opened from a firm's `/start/[slug]` link so returning clients can opt into a separate matter. */
  firmSlug?: string | null;
  onStartNewIntake?: () => Promise<void> | void;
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
  firmSlug = null,
  onStartNewIntake,
}: PublicIntakeFlowProps) {
  const {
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
  } = usePublicIntake(token, { initialMeta, initialUnavailable });

  const [mode, setMode] = useState<IntakeMode>("type");
  const [draft, setDraft] = useState("");
  const [localHint, setLocalHint] = useState<string | null>(null);
  const [uploadOverride, setUploadOverride] = useState<boolean | null>(null);
  const [editingContact, setEditingContact] = useState(false);
  const [showSubmittedTranscript, setShowSubmittedTranscript] = useState(false);
  const [startingNew, setStartingNew] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const sendSeqRef = useRef(0);

  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [draft, adjustTextareaHeight]);

  const assistantSuggestsUpload = useMemo(() => {
    if (complete || submitting) return false;
    const assistantText =
      streamingAssistantMessage.trim() ||
      [...transcript].reverse().find((entry) => entry.role === "assistant")?.text?.trim() ||
      "";
    if (!assistantText) return false;
    return /\b(upload|attach|document|documents|file|files|photo|photos|pdf)\b/i.test(
      assistantText,
    );
  }, [complete, submitting, streamingAssistantMessage, transcript]);

  const uploadOpen =
    uploadOverride ??
    Boolean(
      meta?.documentUploadEnabled &&
        !complete &&
        (evidenceNeeds.length > 0 || assistantSuggestsUpload),
    );

  const refreshMetaAfterUpload = useCallback(() => {
    void loadMeta({ background: true });
  }, [loadMeta]);

  useEffect(() => {
    const unlock = () => unlockIntakeAudioFromGesture();
    window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    window.addEventListener("keydown", unlock, { capture: true });
    window.addEventListener("touchstart", unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
      window.removeEventListener("touchstart", unlock, { capture: true });
    };
  }, []);

  const contactComplete = Boolean(meta?.contactComplete);
  const showContactStep =
    Boolean(meta) && !complete && (!contactComplete || editingContact);
  const hasPersistedUserTurns = transcript.some((entry) => entry.role === "user");
  const hasUserTurns = hasPersistedUserTurns || Boolean(optimisticUserMessage);
  const activeQuestion = questions[0] ?? null;
  const isFirstTurn = !hasUserTurns && questions.length === 0;
  const needsFirstNarrativeMinLength = !hasPersistedUserTurns && questions.length === 0;

  useEffect(() => {
    if (!meta || loading || showContactStep || complete) return;
    const frame = requestAnimationFrame(() => {
      stickThreadScrollToBottom(threadScrollRef.current, {
        streaming: submitting && streamingAssistantMessage.length > 0,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    meta,
    loading,
    showContactStep,
    complete,
    transcript,
    optimisticUserMessage,
    streamingAssistantMessage,
    submitting,
    activeQuestion?.id,
    isFirstTurn,
  ]);

  // Refocus the composer cleanly after each assistant turn finishes in Type mode.
  useEffect(() => {
    if (!submitting && !complete && !showContactStep && mode === "type") {
      textareaRef.current?.focus();
    }
  }, [submitting, complete, showContactStep, mode]);

  // Allow pressing Escape anywhere in Type mode to stop an in-flight response.
  useEffect(() => {
    if (mode !== "type" || !submitting || complete || showContactStep) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancelTurn();
      setLocalHint("Response stopped — edit your message or send a new reply.");
      textareaRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelTurn, complete, mode, showContactStep, submitting]);

  const handleStartNewIntake = useCallback(async () => {
    if (!firmSlug || startingNew) return;
    setStartingNew(true);
    try {
      if (onStartNewIntake) {
        await onStartNewIntake();
        return;
      }
      const res = await fetch(
        `/api/public/firm-intake/${encodeURIComponent(firmSlug)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (!res.ok) {
        toast.error("Could not start a new intake right now. Try again in a moment.");
        return;
      }
      window.location.reload();
    } catch {
      toast.error("Could not start a new intake right now. Try again in a moment.");
    } finally {
      setStartingNew(false);
    }
  }, [firmSlug, onStartNewIntake, startingNew]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-navy-950 px-6">
        <Loader2 className="h-8 w-8 animate-spin text-brand-400" aria-hidden />
        <p className="text-sm font-medium text-white/70">Opening secure intake…</p>
      </div>
    );
  }

  if (unavailable || !meta) {
    return (
      <PublicIntakeChrome firmName="Client intake">
        <div className="intake-matter-sheet p-8 text-center sm:p-10">
          <div className="mx-auto h-1 w-10 rounded-full bg-gold-400" aria-hidden />
          <h1 className="heading-display mt-6 text-[22px]">Link unavailable</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            This intake link may have expired or been revoked. Contact your attorney for a new link.
          </p>
        </div>
      </PublicIntakeChrome>
    );
  }

  if (meta.intakeAvailable === false && !meta.complete) {
    return (
      <PublicIntakeChrome firmName={meta.firmName}>
        <div className="intake-matter-sheet p-8 text-center sm:p-10">
          <div className="mx-auto h-1 w-10 rounded-full bg-gold-400" aria-hidden />
          <h1 className="heading-display mt-6 text-[22px]">Intake unavailable</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            Intake is temporarily unavailable. Please contact {meta.firmName} directly.
          </p>
        </div>
      </PublicIntakeChrome>
    );
  }

  const displayProgress = complete ? 100 : progress;
  const showIntro = !complete;
  const contactDisplayName = meta.clientName?.trim() || meta.label?.trim() || null;

  const switchToTalk = () => {
    if (mode === "talk") return;
    if (submitting) {
      cancelTurn();
    }
    unlockIntakeAudioFromGesture();
    markIntakeTalkFromUserGesture();
    flushSync(() => setMode("talk"));
    startIntakeListenIfGestured();
    document.getElementById("intake-talk-panel")?.focus();
  };

  const handleStop = () => {
    cancelTurn();
    setLocalHint("Response stopped — edit your message or send a new reply.");
    textareaRef.current?.focus();
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || complete || showContactStep) return;

    if (needsFirstNarrativeMinLength && trimmed.length < 20) {
      setLocalHint("Add a sentence or two (at least 20 characters) so we have enough context.");
      return;
    }

    const seq = sendSeqRef.current + 1;
    sendSeqRef.current = seq;
    if (submitting) {
      cancelTurn();
    }

    setLocalHint(null);
    const previousDraft = draft;
    setDraft("");

    const turnPromise = activeQuestion
      ? submitTurn({ answer: { questionId: activeQuestion.id, answer: trimmed } })
      : submitTurn({ narrative: trimmed });

    void turnPromise.catch(() => {
      if (sendSeqRef.current === seq) {
        setDraft((current) => (current.trim() ? current : previousDraft));
      }
    });
  };

  return (
    <PublicIntakeChrome
      firmName={meta.firmName}
      aside={
        showIntro ? (
          <PublicIntakeIntroPanel firmName={meta.firmName} variant="dark" />
        ) : undefined
      }
    >
      {showIntro ? (
        <div className="mb-5 lg:hidden">
          <PublicIntakeIntroPanel
            firmName={meta.firmName}
            collapsed
            variant="light"
          />
        </div>
      ) : null}

      <div className="intake-matter-sheet flex min-h-[min(74dvh,42rem)] flex-col overflow-hidden">
        {/* Sheet header with integrated progress bar */}
        <div className="border-b border-navy-950/8 px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="heading-display break-words text-[20px] leading-[1.15] sm:text-[24px]">
                {meta.caseTitle ? meta.caseTitle : "Tell us what happened"}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-500">
                {contactDisplayName && (
                  <span className="font-medium text-ink-700">For {contactDisplayName}</span>
                )}
                {meta.intakeKind && meta.intakeKind !== "CLIENT" && (
                  <span className="font-medium text-ink-700">
                    {intakeKindLabel[meta.intakeKind]} intake
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" aria-hidden />
                  {!complete && meta.source === "FIRM_PORTAL"
                    ? `Sent to ${meta.firmName} only after you submit all details`
                    : `Shared only with ${meta.firmName}`}
                </span>
              </div>
              {contactComplete && !showContactStep && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-600">
                  <span className="truncate">
                    {[meta.clientName, meta.clientEmail, meta.clientPhone]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {!complete && (
                    <button
                      type="button"
                      onClick={() => setEditingContact(true)}
                      className="font-medium text-navy-900 underline underline-offset-2 hover:text-navy-950"
                    >
                      Edit
                    </button>
                  )}
                </div>
              )}
              {!complete && meta.source === "FIRM_PORTAL" && meta.expiresAt && (
                <p className="mt-1.5 text-[11px] text-ink-500">
                  Private draft · Complete by{" "}
                  {new Date(meta.expiresAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}{" "}
                  (auto-deleted after 30 days if not submitted)
                </p>
              )}
            </div>
            <span
              className="shrink-0 rounded-full bg-navy-950/[0.06] px-2.5 py-1 text-xs font-semibold tabular-nums text-navy-950"
              aria-label={`Intake progress ${displayProgress} percent`}
            >
              {complete ? "Complete" : `${displayProgress}%`}
            </span>
          </div>

          <div className="mt-3 h-1 overflow-hidden rounded-full bg-navy-950/10">
            <div
              className="h-full bg-navy-950 transition-[width] duration-300 ease-out"
              style={{ width: `${displayProgress}%` }}
            />
          </div>
        </div>

        {/* Scrollable body: required contact step first, then conversation thread */}
        <div
          ref={threadScrollRef}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7"
        >
          {showContactStep ? (
            <PublicIntakeContactForm
              firmName={meta.firmName}
              initialName={meta.clientName ?? meta.label}
              initialEmail={meta.clientEmail}
              initialPhone={meta.clientPhone}
              isEditing={editingContact}
              hasPriorConversation={hasUserTurns}
              publicLinkNotice={meta.source === "FIRM_PORTAL"}
              saving={savingContact}
              onSave={async (contact) => {
                const res = await saveContact(contact);
                if (res.ok) {
                  setEditingContact(false);
                }
                return res;
              }}
              onCancel={editingContact ? () => setEditingContact(false) : undefined}
            />
          ) : complete ? (
            <div className="space-y-5">
              <CompleteCard
                evidenceNeeds={evidenceNeeds}
                documentUploadEnabled={Boolean(meta.documentUploadEnabled)}
                uploadedDocuments={meta.uploadedDocuments ?? []}
                token={token}
                clientEmail={meta.clientEmail}
                clientPhone={meta.clientPhone}
                completedAt={meta.completedAt ?? null}
                firmSlug={firmSlug}
                startingNew={startingNew}
                onStartNewIntake={firmSlug ? handleStartNewIntake : undefined}
                onUploadRefresh={refreshMetaAfterUpload}
              />

              {transcript.length > 0 && (
                <div className="rounded-2xl border border-navy-950/10 bg-paper/60">
                  <button
                    type="button"
                    onClick={() => setShowSubmittedTranscript((prev) => !prev)}
                    aria-expanded={showSubmittedTranscript}
                    className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-ink-700 transition-colors hover:text-navy-950"
                  >
                    <span>
                      {showSubmittedTranscript
                        ? "Hide submitted intake conversation"
                        : "View submitted intake conversation"}
                    </span>
                    {showSubmittedTranscript ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
                    )}
                  </button>
                  {showSubmittedTranscript && (
                    <div className="border-t border-navy-950/8 px-4 py-4">
                      <PublicIntakeTranscript
                        entries={transcript}
                        firmName={meta.firmName}
                        caseTitle={meta.caseTitle}
                        optimisticUserMessage={null}
                        streamingAssistantMessage=""
                        submitting={false}
                        activeQuestion={null}
                        complete={complete}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <PublicIntakeTranscript
                entries={transcript}
                firmName={meta.firmName}
                caseTitle={meta.caseTitle}
                optimisticUserMessage={optimisticUserMessage}
                streamingAssistantMessage={streamingAssistantMessage}
                submitting={submitting}
                activeQuestion={activeQuestion}
                complete={complete}
                manageScroll={false}
              />

              {isFirstTurn && !submitting && !complete && (
                <div className="mt-4 pl-11">
                  <p className="text-xs font-medium text-ink-500">Helpful details to mention:</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {STARTER_TOPICS.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full border border-navy-950/10 bg-paper px-3 py-1 text-xs text-ink-700"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pinned conversational composer */}
        {!complete && !showContactStep && (
          <div className="shrink-0 border-t border-navy-950/10 bg-paper/70 px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex rounded-full border border-navy-950/12 bg-white p-0.5"
                role="tablist"
                aria-label="Intake input mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "type"}
                  aria-controls="intake-type-panel"
                  onClick={() => setMode("type")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40 ${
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40 ${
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
                  <p
                    className="hidden max-w-xs truncate text-xs text-ink-500 sm:block"
                    title={activeQuestion.whyItMatters}
                  >
                    {activeQuestion.whyItMatters}
                  </p>
                )}
                {meta.documentUploadEnabled && (
                  <button
                    type="button"
                    onClick={() => setUploadOverride((prev) => !(prev ?? uploadOpen))}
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

            {meta.documentUploadEnabled && (
              <div
                className={
                  uploadOpen
                    ? "mb-3 rounded-2xl border border-navy-950/12 bg-white p-4"
                    : "hidden"
                }
              >
                <PublicIntakeEvidenceUpload
                  token={token}
                  initialUploadedDocuments={meta.uploadedDocuments}
                  onUploaded={refreshMetaAfterUpload}
                />
              </div>
            )}

            {mode === "talk" ? (
              <div
                id="intake-talk-panel"
                role="tabpanel"
                aria-label="Talk intake"
                tabIndex={-1}
                className="focus:outline-none"
              >
                <PublicIntakeVoicePanel
                  token={token}
                  meta={meta}
                  transcript={transcript}
                  questions={questions}
                  complete={complete}
                  submitting={submitting}
                  onSubmitTurn={submitTurn}
                  onCancelTurn={cancelTurn}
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
                      submitting
                        ? "Type to interrupt or follow up…"
                        : isFirstTurn
                          ? "Tell us what happened in your own words…"
                          : "Type your reply…"
                    }
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (
                        localHint &&
                        (!needsFirstNarrativeMinLength || e.target.value.trim().length >= 20)
                      ) {
                        setLocalHint(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && submitting) {
                        e.preventDefault();
                        handleStop();
                        return;
                      }
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    className="max-h-42 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-navy-950 placeholder:text-ink-400 focus:outline-none"
                  />
                  <div className="flex shrink-0 items-center gap-1 pb-0.5 pr-0.5">
                    <button
                      type="button"
                      onClick={switchToTalk}
                      title="Switch to voice conversation"
                      aria-label="Switch to voice conversation"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-500 transition-colors hover:bg-navy-950/[0.06] hover:text-navy-950"
                    >
                      <Mic className="h-4 w-4" />
                    </button>
                    {submitting ? (
                      <>
                        <button
                          type="button"
                          onClick={handleStop}
                          title="Stop response (Esc)"
                          aria-label="Stop response"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-navy-950/15 bg-paper text-navy-950 transition-colors hover:bg-navy-950/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40"
                        >
                          <Square className="h-3.5 w-3.5 fill-current" />
                        </button>
                        {draft.trim() ? (
                          <button
                            type="button"
                            onClick={handleSend}
                            title="Interrupt and send"
                            aria-label="Interrupt and send message"
                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-950 text-white transition-colors hover:bg-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSend}
                        disabled={!draft.trim()}
                        aria-label="Send message"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-950 text-white transition-colors hover:bg-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-950/40 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 px-1 text-[11px] text-ink-500">
                  {submitting
                    ? "Press Esc to stop · Type and press Enter to interrupt"
                    : "Press Enter to send · Shift+Enter for a new line"}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </PublicIntakeChrome>
  );
}

function CompleteCard({
  evidenceNeeds,
  documentUploadEnabled,
  uploadedDocuments,
  token,
  clientEmail,
  clientPhone,
  completedAt,
  firmSlug,
  startingNew,
  onStartNewIntake,
  onUploadRefresh,
}: {
  evidenceNeeds: Array<{ title: string; reason: string }>;
  documentUploadEnabled: boolean;
  uploadedDocuments: IntakeUploadedDocument[];
  token: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  completedAt?: string | null;
  firmSlug?: string | null;
  startingNew?: boolean;
  onStartNewIntake?: () => void;
  onUploadRefresh?: () => void;
}) {
  const [copiedLink, setCopiedLink] = useState(false);

  const reachTarget = [clientEmail?.trim(), clientPhone?.trim()]
    .filter(Boolean)
    .join(" or ");

  const submittedLabel = completedAt
    ? new Date(completedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  const copyUploadLink = async () => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/intake/${token}`
        : `/intake/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      toast.success("Upload link copied — use it anytime to add more documents");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error("Could not copy link");
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-900/15 bg-emerald-50/80 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" />
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold text-emerald-950 sm:text-lg">
            {documentUploadEnabled
              ? "Intake submitted — upload documents anytime"
              : "Thank you — we have what we need for now"}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-emerald-900/90">
            Your legal team will review your intake and reach out
            {reachTarget ? ` at ${reachTarget}` : ""} if anything else is needed.
            {documentUploadEnabled
              ? " You can return to this same link anytime to upload documents—no need to start a second intake."
              : ""}
          </p>
          {submittedLabel && (
            <p className="mt-1 text-xs text-emerald-900/75">Submitted {submittedLabel}</p>
          )}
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
            <>
              <PublicIntakeEvidenceUpload
                token={token}
                variant="complete"
                initialUploadedDocuments={uploadedDocuments}
                className="mt-5"
                onUploaded={onUploadRefresh}
              />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-900/12 bg-white/75 px-3.5 py-2.5">
                <p className="text-xs text-ink-600">
                  Save this private link to upload more files later from any device. Reopening
                  it asks for a one-time code emailed to you.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyUploadLink()}
                  className="shrink-0 bg-white"
                >
                  {copiedLink ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-700" aria-hidden />
                      Link copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      Copy upload link
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
          {firmSlug && onStartNewIntake && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-900/10 pt-3.5 text-xs text-emerald-950/80">
              <span>Have a separate legal matter to submit?</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={startingNew}
                onClick={onStartNewIntake}
                className="h-8 px-2.5 text-xs font-medium text-emerald-950 hover:bg-emerald-900/10"
              >
                {startingNew ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                )}
                Start a new intake
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}