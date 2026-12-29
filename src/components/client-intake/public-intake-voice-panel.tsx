"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import { toast } from "sonner";
import type { IntakeMeta, IntakeQuestion } from "@/components/client-intake/use-public-intake";
import {
  formatQuestionForSpeech,
  intakeCompleteSpeech,
  intakeOpeningSpeech,
} from "@/lib/client-intake/voice-speech";

type BrowserSpeechRecognitionResult = {
  results: ArrayLike<{ 0?: { transcript?: string } }>;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: BrowserSpeechRecognitionResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function canUseMediaRecorder(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

async function playTts(token: string, text: string): Promise<boolean> {
  const res = await fetch(`/api/public/intake/${token}/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const audio = new Audio(url);
    await audio.play();
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("playback failed"));
    });
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function transcribeRecordingBlob(token: string, blob: Blob): Promise<string | null> {
  const form = new FormData();
  form.append("file", blob, "recording.webm");
  const res = await fetch(`/api/public/intake/${token}/voice/transcribe`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { text?: unknown };
  return typeof data.text === "string" ? data.text.trim() : null;
}

function speakBrowser(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!window.speechSynthesis) {
      reject(new Error("No speech synthesis"));
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => resolve();
    utterance.onerror = () => reject(new Error("speech failed"));
    window.speechSynthesis.speak(utterance);
  });
}

export function PublicIntakeVoicePanel({
  token,
  meta,
  questions,
  complete,
  submitting,
  onSubmitTurn,
}: {
  token: string;
  meta: IntakeMeta;
  questions: IntakeQuestion[];
  complete: boolean;
  submitting: boolean;
  onSubmitTurn: (payload: {
    narrative?: string;
    answer?: { questionId: string; answer: string };
  }) => Promise<{ complete: boolean; nextQuestions: IntakeQuestion[] }>;
}) {
  const Recognition = getSpeechRecognition();
  const mediaRecorderSupported = canUseMediaRecorder();
  const voiceInputAvailable = mediaRecorderSupported || Boolean(Recognition);

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(false);

  const stopMediaCapture = useCallback(() => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, []);

  const speak = useCallback(
    async (text: string) => {
      setSpeaking(true);
      try {
        const usedTts = await playTts(token, text);
        if (!usedTts) {
          await speakBrowser(text);
        }
      } catch {
        toast.message("Could not play spoken reply. Read the text on screen.");
      } finally {
        setSpeaking(false);
      }
    },
    [token],
  );

  const runWebSpeechListen = useCallback(() => {
    if (!Recognition) {
      toast.error("Voice input is not supported in this browser. Use Type instead.");
      return;
    }
    if (listening || transcribing || submitting || complete) return;

    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    recognition.onresult = (event: BrowserSpeechRecognitionResult) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      setHeard(transcript);
    };
    recognition.onerror = () => {
      setListening(false);
      toast.message("Could not hear you. Try again or switch to Type.");
    };
    recognition.onend = () => {
      setListening(false);
    };

    setHeard("");
    setListening(true);
    recognition.start();
  }, [Recognition, complete, listening, submitting, transcribing]);

  const runWhisperListen = useCallback(async () => {
    if (listening || transcribing || submitting || complete) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        void (async () => {
          setListening(false);
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          audioChunksRef.current = [];
          stopMediaCapture();

          if (blob.size === 0) {
            toast.message("No audio captured. Try again.");
            return;
          }

          setTranscribing(true);
          try {
            const text = await transcribeRecordingBlob(token, blob);
            if (text) {
              setHeard(text);
              return;
            }
            toast.message("Could not transcribe that. Trying browser speech…");
            runWebSpeechListen();
          } catch {
            toast.message("Could not transcribe that. Trying browser speech…");
            runWebSpeechListen();
          } finally {
            setTranscribing(false);
          }
        })();
      };

      mediaRecorderRef.current = recorder;
      setHeard("");
      setListening(true);
      recorder.start();
    } catch {
      toast.message("Microphone unavailable. Trying browser speech…");
      runWebSpeechListen();
    }
  }, [
    complete,
    listening,
    runWebSpeechListen,
    stopMediaCapture,
    submitting,
    token,
    transcribing,
  ]);

  const runListen = useCallback(() => {
    if (mediaRecorderSupported) {
      void runWhisperListen();
      return;
    }
    runWebSpeechListen();
  }, [mediaRecorderSupported, runWebSpeechListen, runWhisperListen]);

  useEffect(() => {
    if (!heard || submitting) return;
    void (async () => {
      const trimmed = heard.trim();
      if (trimmed.length < 3) {
        toast.message("Please speak a bit more.");
        return;
      }
      try {
        let result;
        if (questions.length === 0) {
          result = await onSubmitTurn({ narrative: trimmed });
        } else {
          const q = questions[0];
          result = await onSubmitTurn({
            answer: { questionId: q.id, answer: trimmed },
          });
        }
        if (result.complete) {
          await speak(intakeCompleteSpeech());
        } else if (result.nextQuestions[0]) {
          await speak(formatQuestionForSpeech(result.nextQuestions[0]));
        }
        setHeard("");
      } catch {
        setHeard("");
      }
    })();
  }, [heard, onSubmitTurn, questions, speak, submitting]);

  useEffect(() => {
    if (complete || startedRef.current) return;
    startedRef.current = true;
    void speak(
      intakeOpeningSpeech(meta.firmName, (meta.pendingQuestions?.length ?? 0) > 0),
    ).then(() => {
      if (questions[0]) {
        void speak(formatQuestionForSpeech(questions[0]));
      }
    });
  }, [complete, meta.firmName, meta.pendingQuestions?.length, questions, speak]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopMediaCapture();
    };
  }, [stopMediaCapture]);

  if (!voiceInputAvailable) {
    return (
      <p className="text-sm text-ink-600">
        Voice input is not available in this browser. Use Type, or call the phone number your firm
        shared.
      </p>
    );
  }

  return (
    <div className="space-y-5" aria-live="polite">
      <div className="rounded-xl border border-navy-950/12 bg-white p-5">
        <VoiceStatus
          listening={listening}
          transcribing={transcribing}
          speaking={speaking}
          submitting={submitting}
        />
        {questions[0] && (
          <p className="mt-4 text-[15px] leading-relaxed text-navy-950">{questions[0].prompt}</p>
        )}
        {questions.length === 0 && !complete && (
          <p className="mt-4 text-sm text-ink-600">
            Tap the microphone and describe what happened. Speak clearly in a quiet place.
          </p>
        )}
        {heard && (
          <p className="mt-3 text-sm text-ink-600">
            Heard: <span className="text-navy-950">{heard}</span>
          </p>
        )}
      </div>

      <VoiceControls
        listening={listening}
        transcribing={transcribing}
        speaking={speaking}
        submitting={submitting}
        complete={complete}
        onListen={runListen}
        onStopListen={() => {
          recognitionRef.current?.stop();
          setListening(false);
          if (mediaRecorderRef.current?.state === "recording") {
            mediaRecorderRef.current.stop();
          } else {
            stopMediaCapture();
          }
        }}
        onRepeat={() => {
          const text = questions[0]
            ? formatQuestionForSpeech(questions[0])
            : intakeOpeningSpeech(meta.firmName, false);
          void speak(text);
        }}
      />

      {meta.voice?.phoneNumber && meta.voice.voicePin && (
        <p className="text-xs leading-relaxed text-ink-600">
          Prefer a phone call? Dial{" "}
          <a className="font-medium text-navy-950" href={`tel:${meta.voice.phoneNumber}`}>
            {meta.voice.phoneNumber}
          </a>{" "}
          and enter code{" "}
          <span className="font-mono font-medium text-navy-950">{meta.voice.voicePin}</span> when
          prompted.
        </p>
      )}
    </div>
  );
}

function VoiceStatus({
  listening,
  transcribing,
  speaking,
  submitting,
}: {
  listening: boolean;
  transcribing: boolean;
  speaking: boolean;
  submitting: boolean;
}) {
  let label = "Ready to listen";
  if (submitting) label = "Saving your answer…";
  else if (transcribing) label = "Transcribing…";
  else if (speaking) label = "Speaking…";
  else if (listening) label = "Listening…";

  return (
    <div className="flex items-center gap-2 text-sm font-medium text-ink-700">
      {(listening || transcribing || speaking || submitting) && (
        <Loader2 className="h-4 w-4 animate-spin text-navy-800" aria-hidden />
      )}
      <span>{label}</span>
    </div>
  );
}

function VoiceControls({
  listening,
  transcribing,
  speaking,
  submitting,
  complete,
  onListen,
  onStopListen,
  onRepeat,
}: {
  listening: boolean;
  transcribing: boolean;
  speaking: boolean;
  submitting: boolean;
  complete: boolean;
  onListen: () => void;
  onStopListen: () => void;
  onRepeat: () => void;
}) {
  const busy = listening || transcribing;

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-2">
      <Button
        type="button"
        className="h-11 w-full bg-navy-950 hover:bg-navy-900 sm:h-10 sm:w-auto"
        disabled={complete || submitting || speaking || busy}
        onClick={onListen}
        aria-label={listening ? "Listening" : "Start speaking your answer"}
      >
        <Mic className="mr-2 h-4 w-4" />
        {listening ? "Listening…" : transcribing ? "Transcribing…" : "Tap to speak"}
      </Button>
      {listening && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full sm:h-10 sm:w-auto"
          onClick={onStopListen}
          aria-label="Stop listening"
        >
          <MicOff className="mr-2 h-4 w-4" />
          Stop
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full sm:h-10 sm:w-auto"
        disabled={complete || speaking}
        onClick={onRepeat}
        aria-label="Repeat the current question aloud"
      >
        <Volume2 className="mr-2 h-4 w-4" />
        Repeat question
      </Button>
    </div>
  );
}