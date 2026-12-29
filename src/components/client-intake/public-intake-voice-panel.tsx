"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import { toast } from "sonner";
import type { IntakeMeta, IntakeQuestion } from "@/components/client-intake/use-public-intake";
import {
  formatQuestionForSpeech,
  intakeCompleteSpeech,
  intakeOpeningSpeech,
} from "@/lib/client-intake/voice-speech";
import {
  registerIntakeListenStarter,
  unregisterIntakeListenStarter,
} from "@/lib/client-intake/intake-talk-gesture";

type BrowserSpeechRecognitionResult = {
  results: ArrayLike<{ 0?: { transcript?: string } }>;
};

type BrowserSpeechRecognitionErrorEvent = {
  error?: string;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: BrowserSpeechRecognitionResult) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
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

async function playTts(
  token: string,
  text: string,
  audioRef: { current: HTMLAudioElement | null },
  objectUrlRef: { current: string | null },
): Promise<boolean> {
  const res = await fetch(`/api/public/intake/${token}/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  objectUrlRef.current = url;
  try {
    const audio = new Audio(url);
    audioRef.current = audio;
    await audio.play();
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("playback failed"));
    });
    return true;
  } catch {
    return false;
  } finally {
    audioRef.current = null;
    if (objectUrlRef.current === url) {
      URL.revokeObjectURL(url);
      objectUrlRef.current = null;
    }
  }
}

function stopSpeakingPlayback(
  audioRef: { current: HTMLAudioElement | null },
  objectUrlRef: { current: string | null },
): void {
  const audio = audioRef.current;
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
    audioRef.current = null;
  }
  if (objectUrlRef.current) {
    URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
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
  transcriptActive = false,
  onSubmitTurn,
}: {
  token: string;
  meta: IntakeMeta;
  questions: IntakeQuestion[];
  complete: boolean;
  submitting: boolean;
  transcriptActive?: boolean;
  onSubmitTurn: (payload: {
    narrative?: string;
    answer?: { questionId: string; answer: string };
  }) => Promise<{
    complete: boolean;
    nextQuestions: IntakeQuestion[];
    assistantMessage?: string | null;
  }>;
}) {
  const Recognition = getSpeechRecognition();
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const runListenRef = useRef<() => void>(() => {});
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsObjectUrlRef = useRef<string | null>(null);
  const speakingGenerationRef = useRef(0);

  const cancelSpeaking = useCallback(() => {
    speakingGenerationRef.current += 1;
    stopSpeakingPlayback(ttsAudioRef, ttsObjectUrlRef);
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string, options?: { serverTts?: boolean }) => {
      const useServerTts = options?.serverTts ?? Boolean(meta.voice?.ttsAvailable);
      const generation = speakingGenerationRef.current + 1;
      speakingGenerationRef.current = generation;
      setSpeaking(true);
      try {
        if (useServerTts) {
          const usedTts = await playTts(token, text, ttsAudioRef, ttsObjectUrlRef);
          if (generation !== speakingGenerationRef.current) return;
          if (usedTts) return;
        }
        if (generation !== speakingGenerationRef.current) return;
        await speakBrowser(text);
      } catch {
        if (generation === speakingGenerationRef.current) {
          toast.message("Could not play spoken reply. Read the text on screen.");
        }
      } finally {
        if (generation === speakingGenerationRef.current) {
          setSpeaking(false);
        }
      }
    },
    [meta.voice?.ttsAvailable, token],
  );

  const runListen = useCallback(() => {
    if (!Recognition) {
      toast.error("Voice input is not supported in this browser. Use Type instead.");
      return;
    }
    if (listening || submitting || complete) return;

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
    recognition.onerror = (event) => {
      setListening(false);
      const code = event.error ?? "";
      if (code === "no-speech" || code === "aborted") {
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        toast.error(
          "Microphone access is blocked. Allow the mic in your browser, or use Type.",
        );
        return;
      }
      toast.message("Could not hear you. Tap to speak again or switch to Type.");
    };
    recognition.onend = () => {
      setListening(false);
    };

    setHeard("");
    setListening(true);
    recognition.start();
  }, [Recognition, complete, listening, submitting]);

  const handleMicPress = useCallback(() => {
    if (speaking) {
      cancelSpeaking();
      runListen();
      return;
    }
    runListen();
  }, [cancelSpeaking, runListen, speaking]);

  useLayoutEffect(() => {
    runListenRef.current = runListen;
  }, [runListen]);

  useLayoutEffect(() => {
    if (!Recognition) return;
    registerIntakeListenStarter(() => {
      runListenRef.current();
    });
    return () => unregisterIntakeListenStarter();
  }, [Recognition]);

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
        } else if (result.assistantMessage?.trim()) {
          await speak(result.assistantMessage.trim(), { serverTts: true });
        } else if (result.nextQuestions[0]) {
          await speak(formatQuestionForSpeech(result.nextQuestions[0]));
        }
        setHeard("");
        if (!result.complete) {
          runListen();
        }
      } catch {
        setHeard("");
      }
    })();
  }, [heard, onSubmitTurn, questions, runListen, speak, submitting]);

  if (!Recognition) {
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
        <VoiceStatus listening={listening} speaking={speaking} submitting={submitting} />
        {questions[0] && !transcriptActive && (
          <p className="mt-4 text-[15px] leading-relaxed text-navy-950">{questions[0].prompt}</p>
        )}
        {questions.length === 0 && !complete && (
          <p className="mt-4 text-sm text-ink-600">
            {listening
              ? "Describe what happened. Speak clearly in a quiet place."
              : "Tap the microphone and describe what happened. Speak clearly in a quiet place."}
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
        speaking={speaking}
        submitting={submitting}
        complete={complete}
        onListen={handleMicPress}
        onStopListen={() => {
          recognitionRef.current?.stop();
          setListening(false);
        }}
        onRepeat={() => {
          const text = questions[0]
            ? formatQuestionForSpeech(questions[0])
            : intakeOpeningSpeech(
                meta.firmName,
                (meta.pendingQuestions?.length ?? 0) > 0,
              );
          void speak(text, { serverTts: true });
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
  speaking,
  submitting,
}: {
  listening: boolean;
  speaking: boolean;
  submitting: boolean;
}) {
  let label = "Ready when you are — tap the mic";
  if (submitting) label = "Saving your answer…";
  else if (speaking) label = "Speaking… Tap mic to reply.";
  else if (listening) label = "Listening…";

  return (
    <div className="flex items-center gap-2 text-sm font-medium text-ink-700">
      {(listening || speaking || submitting) && (
        <Loader2 className="h-4 w-4 animate-spin text-navy-800" aria-hidden />
      )}
      <span>{label}</span>
    </div>
  );
}

function VoiceControls({
  listening,
  speaking,
  submitting,
  complete,
  onListen,
  onStopListen,
  onRepeat,
}: {
  listening: boolean;
  speaking: boolean;
  submitting: boolean;
  complete: boolean;
  onListen: () => void;
  onStopListen: () => void;
  onRepeat: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-2">
      <Button
        type="button"
        className="h-11 w-full bg-navy-950 hover:bg-navy-900 sm:h-10 sm:w-auto"
        disabled={complete || submitting || listening}
        onClick={onListen}
        aria-label={
          listening
            ? "Listening"
            : speaking
              ? "Stop speaking and listen for your reply"
              : "Start speaking your answer"
        }
      >
        <Mic className="mr-2 h-4 w-4" />
        {listening ? "Listening…" : speaking ? "Tap to reply" : "Tap to speak"}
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