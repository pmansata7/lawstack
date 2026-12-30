"use client";

import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, Mic, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { usePublicIntake } from "@/components/client-intake/use-public-intake";
import { PublicIntakeVoicePanel } from "@/components/client-intake/public-intake-voice-panel";
import { PublicIntakeEvidenceUpload } from "@/components/client-intake/public-intake-evidence-upload";
import { PublicIntakeTranscript } from "@/components/client-intake/public-intake-transcript";
import { unlockIntakeAudioFromGesture } from "@/lib/client-intake/intake-audio-unlock";
import {
  markIntakeTalkFromUserGesture,
  startIntakeListenIfGestured,
} from "@/lib/client-intake/intake-talk-gesture";
import { PublicIntakeIntroPanel } from "@/components/client-intake/public-intake-intro-panel";
type IntakeMode = "type" | "talk";

export function PublicIntakeFlow({ token }: { token: string }) {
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
    submitTurn,
  } = usePublicIntake(token);

  const [mode, setMode] = useState<IntakeMode>("type");
  const [narrative, setNarrative] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-navy-800" />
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

  const intakeStarted = transcript.length > 0;
  const showIntro = !complete;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-paper pb-[env(safe-area-inset-bottom)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[min(52vh,420px)] max-w-5xl bg-[radial-gradient(ellipse_at_top,rgba(29,95,204,0.05),rgba(19,43,86,0.02)_48%,transparent_78%)]"
      />

      <header className="relative border-b border-navy-950/8 bg-paper/80 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <Logo />
          <div className="flex min-w-0 max-w-[58%] items-center gap-2 sm:max-w-none sm:gap-3">
            <span
              className="truncate rounded-full bg-navy-950/[0.06] px-3 py-1.5 text-[12px] font-semibold text-navy-950 ring-1 ring-navy-950/[0.06] sm:max-w-[14rem]"
              title={meta.firmName}
            >
              {meta.firmName}
            </span>
            <span className="hidden shrink-0 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-500 sm:inline">
              Secure intake
            </span>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:py-14">
        <div
          className={
            showIntro
              ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-12 xl:gap-16"
              : "mx-auto max-w-3xl"
          }
        >
          {showIntro ? (
            <PublicIntakeIntroPanel
              firmName={meta.firmName}
              collapsed={intakeStarted}
              className="mb-10 lg:mb-0"
            />
          ) : null}

          <div className="surface-card-lg min-w-0 p-5 sm:p-7 lg:p-8">
            {!showIntro ? (
              <p className="text-sm font-medium text-ink-600">{meta.firmName}</p>
            ) : null}
            <h1
              className={`break-words heading-display text-[24px] leading-[1.12] sm:text-[30px] ${
                showIntro ? "" : "mt-2"
              }`}
            >
              {meta.caseTitle ? `Tell us about ${meta.caseTitle}` : "Tell us what happened"}
            </h1>
            {meta.label && <p className="mt-2 text-sm text-ink-600">For {meta.label}</p>}
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-700 sm:mt-4">
              Answer at your own pace—type or use Talk. Everything you share goes only to your legal
              team.
            </p>

        <div className="mt-7 sm:mt-8">
          <div className="flex items-center justify-between text-xs font-medium text-ink-600">
            <span>Progress</span>
            <span>{complete ? 100 : progress}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-950/10">
            <div
              className="h-full bg-navy-900 transition-[width] duration-300 ease-out"
              style={{ width: `${complete ? 100 : progress}%` }}
            />
          </div>
        </div>

        {!complete && (
          <div className="mt-7 sm:mt-8">
            <p className="text-sm font-medium text-navy-950">How would you like to respond?</p>
            <div
              className="mt-3 grid w-full grid-cols-2 rounded-xl border border-navy-950/12 bg-white p-1 sm:inline-flex sm:w-auto"
              role="tablist"
              aria-label="Intake input mode"
            >
              <ModeTab
                active={mode === "talk"}
                onClick={() => {
                  unlockIntakeAudioFromGesture();
                  markIntakeTalkFromUserGesture();
                  flushSync(() => setMode("talk"));
                  startIntakeListenIfGestured();
                }}
                icon={<Mic className="h-4 w-4" />}
                label="Talk"
                ariaControls="intake-talk-panel"
              />
              <ModeTab
                active={mode === "type"}
                onClick={() => setMode("type")}
                icon={<PenLine className="h-4 w-4" />}
                label="Type"
                ariaControls="intake-type-panel"
              />
            </div>
          </div>
        )}

        {(transcript.length > 0 || submitting) && !complete && (
          <PublicIntakeTranscript
            entries={transcript}
            submitting={submitting}
            className="mt-6 sm:mt-7"
          />
        )}

        {complete ? (
          <CompleteCard
            evidenceNeeds={evidenceNeeds}
            documentUploadEnabled={Boolean(meta.documentUploadEnabled)}
            token={token}
          />
        ) : mode === "talk" ? (
          <div id="intake-talk-panel" className="mt-7 sm:mt-8" role="tabpanel" aria-label="Talk intake">
            <PublicIntakeVoicePanel
              token={token}
              meta={meta}
              questions={questions}
              complete={complete}
              submitting={submitting}
              onSubmitTurn={submitTurn}
            />
          </div>
        ) : questions.length === 0 ? (
          <div id="intake-type-panel" className="mt-7 space-y-3 sm:mt-8" role="tabpanel" aria-label="Type intake">
            <Label htmlFor="client-narrative" className="text-sm font-medium text-navy-950">
              In your own words, what is this matter about?
            </Label>
            <p className="text-sm leading-relaxed text-ink-600">
              Include what happened, key dates, and what you hope to achieve. We only ask follow-up
              questions if we need more detail.
            </p>
            <Textarea
              id="client-narrative"
              rows={7}
              className="resize-y border-navy-950/15 bg-white text-base shadow-none md:text-[15px]"
              placeholder="Include key dates, names, amounts owed or damages, and what you want to achieve…"
              value={narrative}
              onChange={(e) => setNarrative(e.target.value)}
            />
            {narrative.trim().length > 0 && narrative.trim().length < 20 && (
              <p className="text-xs text-ink-600">
                Add a bit more detail (at least 20 characters) to continue.
              </p>
            )}
            {submitError && (
              <p role="alert" className="text-sm text-red-700">
                {submitError}
              </p>
            )}
            <Button
              type="button"
              className="h-11 w-full bg-navy-950 hover:bg-navy-900 sm:h-10 sm:w-auto"
              disabled={submitting || narrative.trim().length < 20}
              onClick={() => {
                void submitTurn({ narrative: narrative.trim() }).catch(() => {});
              }}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Continue
            </Button>
          </div>
        ) : (
          <div id="intake-type-panel" className="mt-8 space-y-6 sm:mt-10" role="tabpanel" aria-label="Type intake">
            {transcript.length > 0 && questions[0] ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium text-navy-950">Your answer</p>
                  {questions[0].whyItMatters ? (
                    <p className="mt-1 text-xs leading-relaxed text-ink-600">
                      {questions[0].whyItMatters}
                    </p>
                  ) : null}
                </div>
                <TranscriptTypeReply
                  value={answers[questions[0].id] ?? ""}
                  onChange={(value) =>
                    setAnswers((prev) => ({ ...prev, [questions[0].id]: value }))
                  }
                  submitting={submitting}
                  submitError={submitError}
                  onSubmit={() => {
                    const q = questions[0];
                    const text = (answers[q.id] ?? "").trim();
                    if (!text) {
                      toast.message("Type your reply to continue");
                      return;
                    }
                    void submitTurn({
                      answer: { questionId: q.id, answer: text },
                    })
                      .then(() => {
                        setAnswers((prev) => {
                          const next = { ...prev };
                          delete next[q.id];
                          return next;
                        });
                      })
                      .catch(() => {});
                  }}
                />
              </div>
            ) : (
              <>
                {questions.map((q) => (
                  <div key={q.id} className="space-y-2">
                    <Label className="text-sm font-medium text-navy-950">{q.prompt}</Label>
                    {q.whyItMatters && (
                      <p className="text-xs leading-relaxed text-ink-600">{q.whyItMatters}</p>
                    )}
                    <Textarea
                      rows={3}
                      className="border-navy-950/15 bg-white shadow-none"
                      value={answers[q.id] ?? ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                    />
                  </div>
                ))}
                {submitError && (
                  <p role="alert" className="text-sm text-red-700">
                    {submitError}
                  </p>
                )}
                <Button
                  type="button"
                  className="h-11 w-full bg-navy-950 hover:bg-navy-900 sm:h-10 sm:w-auto"
                  disabled={submitting}
                  onClick={() => {
                    const first = questions.find((q) => (answers[q.id] ?? "").trim());
                    if (!first) {
                      toast.message("Answer at least one question to continue");
                      return;
                    }
                    void submitTurn({
                      answer: { questionId: first.id, answer: answers[first.id] },
                    }).catch(() => {});
                  }}
                >
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Submit answers
                </Button>
              </>
            )}
          </div>
        )}

        {meta.documentUploadEnabled && !complete && (
          <div className="mt-10 border-t border-navy-950/10 pt-10">
            <PublicIntakeEvidenceUpload token={token} />
          </div>
        )}
          </div>
        </div>
      </main>
    </div>
  );
}

function TranscriptTypeReply({
  value,
  onChange,
  submitting,
  submitError,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  submitting: boolean;
  submitError: string | null;
  onSubmit: () => void;
}) {
  const trimmed = value.trim();
  return (
    <div className="space-y-3">
      <Label htmlFor="intake-type-reply" className="sr-only">
        Your reply
      </Label>
      <Textarea
        id="intake-type-reply"
        rows={4}
        className="resize-y border-navy-950/15 bg-white text-base shadow-none md:text-[15px]"
        placeholder="Your reply…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && trimmed && !submitting) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {submitError && (
        <p role="alert" className="text-sm text-red-700">
          {submitError}
        </p>
      )}
      <Button
        type="button"
        className="h-11 w-full bg-navy-950 hover:bg-navy-900 sm:h-10 sm:w-auto"
        disabled={submitting || !trimmed}
        onClick={onSubmit}
      >
        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Continue
      </Button>
    </div>
  );
}

function ModeTab({
  active,
  onClick,
  icon,
  label,
  ariaControls,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  ariaControls: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-controls={ariaControls}
      className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-navy-950 text-white"
          : "text-ink-700 hover:bg-navy-950/5"
      }`}
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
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
    <div className="mt-10 rounded-2xl border border-emerald-900/15 bg-emerald-50/80 p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-800" />
        <div>
          <h2 className="font-heading text-lg font-semibold text-emerald-950">
            Thank you — we have what we need for now
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-emerald-900/90">
            Your legal team will review your answers and reach out if anything else is needed.
          </p>
          {evidenceNeeds.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-emerald-950">
                Documents to gather (if you have them)
              </p>
              <ul className="mt-3 space-y-2">
                {evidenceNeeds.map((item) => (
                  <li
                    key={item.title}
                    className="rounded-lg border border-emerald-900/10 bg-white/60 px-3 py-2 text-sm text-ink-800"
                  >
                    <span className="font-medium">{item.title}</span>
                    {item.reason && (
                      <span className="mt-0.5 block text-ink-600">{item.reason}</span>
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
              className="mt-6"
            />
          )}
        </div>
      </div>
    </div>
  );
}