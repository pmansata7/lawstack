"use client";

import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, Mic, PenLine } from "lucide-react";
import { toast } from "sonner";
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
import { PublicIntakeChrome } from "@/components/client-intake/public-intake-chrome";

type IntakeMode = "type" | "talk";

const INTAKE_TEXTAREA =
  "intake-field resize-y text-base shadow-none md:text-[15px] min-h-[8.5rem]";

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
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-navy-950 px-6">
        <Loader2 className="h-9 w-9 animate-spin text-brand-400" aria-hidden />
        <p className="text-sm font-medium text-white/70">Opening secure intake…</p>
      </div>
    );
  }

  if (unavailable || !meta) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-navy-950 px-6 py-16">
        <div className="intake-matter-sheet max-w-md p-8 text-center">
          <IntakeGoldBar />
          <h1 className="heading-display mt-6 text-[22px]">Link unavailable</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            This intake link may have expired or been revoked. Contact your attorney for a new link.
          </p>
        </div>
      </div>
    );
  }

  if (meta.intakeAvailable === false && !meta.complete) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-navy-950 px-6 py-16">
        <div className="intake-matter-sheet max-w-md p-8 text-center">
          <IntakeGoldBar />
          <h1 className="heading-display mt-6 text-[22px]">Intake unavailable</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            Intake is temporarily unavailable. Please contact {meta.firmName} directly.
          </p>
        </div>
      </div>
    );
  }

  const intakeStarted = transcript.length > 0;
  const showIntro = !complete;

  return (
    <PublicIntakeChrome
      firmName={meta.firmName}
      aside={
        showIntro ? (
          <PublicIntakeIntroPanel
            firmName={meta.firmName}
            variant="dark"
            collapsed={intakeStarted}
          />
        ) : undefined
      }
    >
      {showIntro ? (
        <PublicIntakeIntroPanel
          firmName={meta.firmName}
          collapsed={intakeStarted}
          className="mb-8 lg:hidden"
        />
      ) : null}

      <div className="intake-matter-sheet">
        <IntakeGoldBar />
        <div className="p-5 sm:p-8 sm:pt-7">
          <p className="section-kicker">Matter intake</p>
          {!showIntro ? (
            <p className="mt-2 text-sm font-medium text-ink-600">{meta.firmName}</p>
          ) : null}
          <h1 className="heading-display mt-2 break-words text-[26px] leading-[1.1] sm:text-[32px]">
            {meta.caseTitle ? `Tell us about ${meta.caseTitle}` : "Tell us what happened"}
          </h1>
          {meta.label ? (
            <p className="mt-2 text-sm font-medium text-ink-600">For {meta.label}</p>
          ) : null}
          <p className="mt-3 max-w-xl text-[15px] leading-[1.65] text-ink-600 sm:mt-4">
            Share at your own pace—type or talk. Everything stays with your legal team only.
          </p>

          <div className="mt-7 border-y border-navy-950/[0.06] py-5 sm:mt-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                  Progress
                </p>
                <p className="mt-1 font-heading text-2xl font-semibold tabular-nums tracking-tight text-navy-950">
                  {complete ? 100 : progress}
                  <span className="text-base font-semibold text-ink-500">%</span>
                </p>
              </div>
              <div className="h-2 max-w-[14rem] flex-1 overflow-hidden rounded-full bg-surface ring-1 ring-navy-950/[0.06]">
                <div
                  className="h-full rounded-full bg-brand-600 transition-[width] duration-300 ease-out"
                  style={{ width: `${complete ? 100 : progress}%` }}
                />
              </div>
            </div>
          </div>

        {!complete && (
          <div className="mt-7 sm:mt-8">
            <p className="text-[13px] font-semibold text-navy-950">How would you like to respond?</p>
            <div className="intake-mode-tabs mt-3" role="tablist" aria-label="Intake input mode">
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
              className={INTAKE_TEXTAREA}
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
              className="intake-primary-btn w-full sm:w-auto"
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
                      className="intake-field min-h-[5.5rem] shadow-none"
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
                  className="intake-primary-btn w-full sm:w-auto"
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
          <div className="mt-10 border-t border-navy-950/[0.06] pt-10">
            <PublicIntakeEvidenceUpload token={token} />
          </div>
        )}
        </div>
      </div>
    </PublicIntakeChrome>
  );
}

function IntakeGoldBar() {
  return (
    <div
      aria-hidden
      className="h-[3px] bg-[linear-gradient(90deg,#9a6b1f_0%,#d4a84a_45%,#9a6b1f_100%)]"
    />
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
        className="intake-field min-h-[6rem] shadow-none"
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
        className="intake-primary-btn w-full sm:w-auto"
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
      className={`flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
        active
          ? "bg-navy-950 text-white shadow-soft"
          : "text-ink-600 hover:bg-white/80 hover:text-navy-950"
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
    <div className="mt-8 overflow-hidden rounded-2xl bg-surface ring-1 ring-navy-950/[0.08]">
      <div aria-hidden className="h-1 bg-success-500/80" />
      <div className="flex items-start gap-3 p-6 sm:p-8">
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success-500" />
        <div>
          <h2 className="font-heading text-lg font-semibold text-navy-950">
            Thank you — we have what we need for now
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            Your legal team will review your answers and reach out if anything else is needed.
          </p>
          {evidenceNeeds.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-navy-950">
                Documents to gather (if you have them)
              </p>
              <ul className="mt-3 space-y-2">
                {evidenceNeeds.map((item) => (
                  <li
                    key={item.title}
                    className="rounded-xl bg-white px-3 py-2.5 text-sm text-ink-800 ring-1 ring-navy-950/[0.06]"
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