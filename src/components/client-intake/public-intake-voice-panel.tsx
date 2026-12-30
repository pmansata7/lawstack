"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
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
  playIntakeTts,
  prefetchIntakeTtsPlayback,
  type IntakeTtsPrefetch,
} from "@/lib/client-intake/intake-tts-playback";
import {
  consumeIntakeTalkFromUserGesture,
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

function canUseMediaRecorder(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined";
}

function stopSpokenPlayback(
  playbackRef: MutableRefObject<HTMLAudioElement | null>,
  playbackEndRef?: MutableRefObject<(() => void) | null>,
) {
  playbackEndRef?.current?.();
  if (playbackEndRef) {
    playbackEndRef.current = null;
  }
  if (typeof window !== "undefined") {
    window.speechSynthesis?.cancel();
  }
  const audio = playbackRef.current;
  if (audio) {
    audio.pause();
    audio.src = "";
    playbackRef.current = null;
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

function speechForTurn(result: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  nextQuestions: IntakeQuestion[];
}): string | null {
  const spoken = result.spokenMessage?.trim();
  if (spoken) return spoken;
  const assistant = result.assistantMessage?.trim();
  if (assistant) return assistant;
  if (result.nextQuestions[0]) return formatQuestionForSpeech(result.nextQuestions[0]);
  return null;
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
    fromVoice?: boolean;
    voiceSttPath?: "browser" | "whisper";
    errorSurface?: "inline" | "toast";
  }) => Promise<{
    complete: boolean;
    nextQuestions: IntakeQuestion[];
    assistantMessage?: string | null;
    spokenMessage?: string | null;
  }>;
}) {
  const Recognition = getSpeechRecognition();
  const preferWhisper =
    Boolean(meta.voice?.sttAvailable ?? meta.voice?.ttsAvailable) &&
    canUseMediaRecorder();
  const voiceInputAvailable = preferWhisper || Boolean(Recognition);

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [listenMode, setListenMode] = useState<"whisper" | "browser" | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const playbackRef = useRef<HTMLAudioElement | null>(null);
  const playbackEndRef = useRef<(() => void) | null>(null);
  const speakingGenerationRef = useRef(0);
  const runListenRef = useRef<() => void>(() => {});
  const pendingVoiceSttPathRef = useRef<"browser" | "whisper">("browser");
  const ttsPrefetchRef = useRef<IntakeTtsPrefetch | null>(null);
  const voiceTurnInFlightRef = useRef(false);
  const openingPlayedRef = useRef(false);
  const pendingListenAfterOpeningRef = useRef(false);

  const speak = useCallback(
    async (
      text: string,
      options?: { serverTts?: boolean; prefetched?: IntakeTtsPrefetch | null },
    ) => {
      const useServerTts = options?.serverTts ?? Boolean(meta.voice?.ttsAvailable);
      const generation = speakingGenerationRef.current + 1;
      speakingGenerationRef.current = generation;
      if (options?.prefetched !== ttsPrefetchRef.current) {
        ttsPrefetchRef.current?.abort();
      }
      ttsPrefetchRef.current = null;
      setSpeaking(true);
      try {
        if (useServerTts) {
          const usedTts = await playIntakeTts(token, text, options?.prefetched ?? null);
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
          playbackRef.current = null;
        }
      }
    },
    [meta.voice?.ttsAvailable, token],
  );

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setListening(false);
  }, []);

  const transcribeBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      setTranscribing(true);
      try {
        const form = new FormData();
        const ext = mimeType.includes("mp4") ? "m4a" : "webm";
        form.append("audio", blob, `utterance.${ext}`);
        const res = await fetch(`/api/public/intake/${token}/voice/transcribe`, {
          method: "POST",
          body: form,
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { text?: string };
        return data.text?.trim() ?? "";
      } catch {
        return null;
      } finally {
        setTranscribing(false);
      }
    },
    [token],
  );

  const runBrowserSpeechListen = useCallback(() => {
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
    recognition.onerror = (event) => {
      setListening(false);
      setListenMode(null);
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
      setListenMode(null);
    };

    setHeard("");
    pendingVoiceSttPathRef.current = "browser";
    setListenMode("browser");
    setListening(true);
    recognition.start();
  }, [Recognition, complete, listening, submitting, transcribing]);

  const runWhisperListen = useCallback(async () => {
    if (listening || transcribing || submitting || complete) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setListening(false);
        setListenMode(null);
        const blob = new Blob(chunks, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        if (blob.size < 200) {
          toast.message("Did not catch audio. Tap the mic and try again.");
          return;
        }
        void transcribeBlob(blob, blob.type).then((text) => {
          if (text) {
            pendingVoiceSttPathRef.current = "whisper";
            setHeard(text);
            return;
          }
          toast.message("Could not transcribe. Trying browser listening…");
          runBrowserSpeechListen();
        });
      };

      setHeard("");
      setListenMode("whisper");
      setListening(true);
      recorder.start();
    } catch {
      runBrowserSpeechListen();
    }
  }, [
    complete,
    listening,
    runBrowserSpeechListen,
    submitting,
    transcribeBlob,
    transcribing,
  ]);

  const runListen = useCallback(() => {
    if (listening || transcribing || submitting || complete) return;
    speakingGenerationRef.current += 1;
    setSpeaking(false);
    ttsPrefetchRef.current?.abort();
    ttsPrefetchRef.current = null;
    stopSpokenPlayback(playbackRef, playbackEndRef);
    if (preferWhisper) {
      void runWhisperListen();
    } else {
      runBrowserSpeechListen();
    }
  }, [
    complete,
    listening,
    preferWhisper,
    runBrowserSpeechListen,
    runWhisperListen,
    submitting,
    transcribing,
  ]);

  useLayoutEffect(() => {
    runListenRef.current = runListen;
  }, [runListen]);

  useLayoutEffect(() => {
    if (consumeIntakeTalkFromUserGesture()) {
      pendingListenAfterOpeningRef.current = true;
    }
  }, []);

  useLayoutEffect(() => {
    if (!voiceInputAvailable) return;
    registerIntakeListenStarter(() => {
      runListenRef.current();
    });
    return () => unregisterIntakeListenStarter();
  }, [voiceInputAvailable]);

  useEffect(() => {
    if (complete || openingPlayedRef.current || !voiceInputAvailable) return;

    const gestured = pendingListenAfterOpeningRef.current;
    const isFresh = questions.length === 0;
    if (!isFresh && !gestured) return;

    openingPlayedRef.current = true;
    pendingListenAfterOpeningRef.current = false;

    const hasPendingQuestions =
      questions.length > 0 || (meta.pendingQuestions?.length ?? 0) > 0;
    const opening = intakeOpeningSpeech(meta.firmName, hasPendingQuestions);
    const prefetch = meta.voice?.ttsAvailable
      ? prefetchIntakeTtsPlayback(token, opening)
      : null;

    void (async () => {
      try {
        await speak(opening, { prefetched: prefetch });
      } finally {
        if (isFresh || gestured) {
          runListen();
        }
      }
    })();
  }, [
    complete,
    meta.firmName,
    meta.pendingQuestions?.length,
    meta.voice?.ttsAvailable,
    questions.length,
    runListen,
    speak,
    token,
    voiceInputAvailable,
  ]);

  useEffect(() => {
    if (!heard || submitting || transcribing || voiceTurnInFlightRef.current) return;

    const trimmed = heard.trim();
    if (trimmed.length < 2) {
      toast.message("Please speak a bit more.");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset stale partial transcript
      setHeard("");
      return;
    }

    // Clear before await so a re-run cannot submit the same utterance twice.
    setHeard("");
    voiceTurnInFlightRef.current = true;
    const voiceSttPath = pendingVoiceSttPathRef.current;
    const turnPayload = {
      fromVoice: true as const,
      voiceSttPath,
      errorSurface: "toast" as const,
    };
    const questionsSnapshot = questions;

    void (async () => {
      try {
        let result;
        if (questionsSnapshot.length === 0) {
          result = await onSubmitTurn({ narrative: trimmed, ...turnPayload });
        } else {
          const q = questionsSnapshot[0];
          result = await onSubmitTurn({
            answer: { questionId: q.id, answer: trimmed },
            ...turnPayload,
          });
        }
        if (result.complete) {
          await speak(intakeCompleteSpeech());
        } else {
          const line = speechForTurn(result);
          const prefetch =
            line && meta.voice?.ttsAvailable
              ? prefetchIntakeTtsPlayback(token, line)
              : null;
          ttsPrefetchRef.current?.abort();
          ttsPrefetchRef.current = prefetch;
          if (line) {
            await speak(line, { prefetched: prefetch });
            ttsPrefetchRef.current = null;
          }
        }
        if (!result.complete) {
          runListen();
        }
      } catch {
        // submitTurn surfaces errors via toast
      } finally {
        voiceTurnInFlightRef.current = false;
      }
    })();
  }, [
    heard,
    meta.voice?.ttsAvailable,
    onSubmitTurn,
    questions,
    runListen,
    speak,
    submitting,
    transcribing,
    token,
  ]);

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
        {questions.length === 0 && !complete && (
          <p className="mt-4 text-sm text-ink-600">
            {listening
              ? listenMode === "whisper"
                ? "Recording… tap Stop when you are finished speaking."
                : "Describe what happened. Speak clearly in a quiet place."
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
        submitting={submitting || transcribing}
        complete={complete}
        onListen={runListen}
        onStopListen={stopListening}
        onRepeat={() => {
          speakingGenerationRef.current += 1;
          setSpeaking(false);
          stopSpokenPlayback(playbackRef, playbackEndRef);
          const text = questions[0]
            ? formatQuestionForSpeech(questions[0])
            : intakeOpeningSpeech(
                meta.firmName,
                (meta.pendingQuestions?.length ?? 0) > 0,
              );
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
  let label = "Ready when you are — tap the mic";
  if (submitting) label = transcribing ? "Understanding what you said…" : "Saving your answer…";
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
        disabled={complete || (speaking && !listening)}
        onClick={onRepeat}
        aria-label="Repeat the current question aloud"
      >
        <Volume2 className="mr-2 h-4 w-4" />
        Repeat question
      </Button>
    </div>
  );
}