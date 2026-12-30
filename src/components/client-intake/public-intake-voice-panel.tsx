"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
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

type BrowserSpeechRecognitionResultItem = {
  isFinal?: boolean;
  0?: { transcript?: string };
};

type BrowserSpeechRecognitionResult = {
  resultIndex?: number;
  results: ArrayLike<BrowserSpeechRecognitionResultItem>;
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
  abort?: () => void;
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
    onAssistantDone?: (assistantMessage: string) => void;
  }) => Promise<{
    complete: boolean;
    nextQuestions: IntakeQuestion[];
    assistantMessage?: string | null;
    spokenMessage?: string | null;
  }>;
}) {
  const Recognition = getSpeechRecognition();
  // Prefer instant native Web Speech Recognition (live interim words + automatic end-of-speech)
  // whenever available, and automatically fall back to Whisper upload on unsupported browsers.
  const canWhisper = Boolean(meta.voice?.ttsAvailable) && canUseMediaRecorder();
  const preferBrowserSpeech = Boolean(Recognition);
  const voiceInputAvailable = preferBrowserSpeech || canWhisper;

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [interimHeard, setInterimHeard] = useState("");
  const [listenMode, setListenMode] = useState<"whisper" | "browser" | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const playbackAbortRef = useRef<AbortController | null>(null);
  const speakingGenerationRef = useRef(0);
  const runListenRef = useRef<() => void>(() => {});
  const pendingVoiceSttPathRef = useRef<"browser" | "whisper">("browser");
  const ttsPrefetchRef = useRef<{ text: string; prefetch: IntakeTtsPrefetch } | null>(null);
  const voiceTurnInFlightRef = useRef(false);

  const stopPlayback = useCallback(() => {
    speakingGenerationRef.current += 1;
    playbackAbortRef.current?.abort();
    playbackAbortRef.current = null;
    ttsPrefetchRef.current?.prefetch.abort();
    ttsPrefetchRef.current = null;
    if (typeof window !== "undefined") {
      window.speechSynthesis?.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakBrowser = useCallback((text: string, signal: AbortSignal): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        resolve();
        return;
      }
      if (!window.speechSynthesis) {
        reject(new Error("No speech synthesis"));
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const onAbort = () => {
        window.speechSynthesis.cancel();
        resolve();
      };
      signal.addEventListener("abort", onAbort, { once: true });
      utterance.onend = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      utterance.onerror = () => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) resolve();
        else reject(new Error("speech failed"));
      };
      window.speechSynthesis.speak(utterance);
    });
  }, []);

  const speak = useCallback(
    async (
      text: string,
      options?: { serverTts?: boolean; prefetched?: IntakeTtsPrefetch | null },
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const useServerTts = options?.serverTts ?? Boolean(meta.voice?.ttsAvailable);
      const generation = speakingGenerationRef.current + 1;
      speakingGenerationRef.current = generation;

      playbackAbortRef.current?.abort();
      const abortController = new AbortController();
      playbackAbortRef.current = abortController;

      if (options?.prefetched && options.prefetched !== ttsPrefetchRef.current?.prefetch) {
        ttsPrefetchRef.current?.prefetch.abort();
      }
      ttsPrefetchRef.current = null;

      setSpeaking(true);
      try {
        if (useServerTts) {
          const usedTts = await playIntakeTts(token, trimmed, {
            prefetched: options?.prefetched ?? null,
            signal: abortController.signal,
          });
          if (generation !== speakingGenerationRef.current || abortController.signal.aborted) {
            return;
          }
          if (usedTts) return;
        }
        if (generation !== speakingGenerationRef.current || abortController.signal.aborted) {
          return;
        }
        await speakBrowser(trimmed, abortController.signal);
      } catch {
        if (generation === speakingGenerationRef.current && !abortController.signal.aborted) {
          toast.message("Could not play spoken reply. Read the text on screen.");
        }
      } finally {
        if (generation === speakingGenerationRef.current) {
          setSpeaking(false);
          if (playbackAbortRef.current === abortController) {
            playbackAbortRef.current = null;
          }
        }
      }
    },
    [meta.voice?.ttsAvailable, speakBrowser, token],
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
    setInterimHeard("");
  }, []);

  // Ensure mic & audio cleanly stop when leaving Voice mode or unmounting.
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      playbackAbortRef.current?.abort();
      ttsPrefetchRef.current?.prefetch.abort();
      if (typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
    };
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
          toast.message("Could not transcribe. Tap the mic to try again or type your reply.");
        });
      };

      setHeard("");
      setInterimHeard("");
      setListenMode("whisper");
      setListening(true);
      recorder.start();
    } catch {
      toast.error("Microphone access is blocked. Allow the mic in your browser, or type your reply.");
    }
  }, [complete, listening, submitting, transcribeBlob, transcribing]);

  const runBrowserSpeechListen = useCallback(() => {
    if (!Recognition) {
      if (canWhisper) {
        void runWhisperListen();
        return;
      }
      toast.error("Voice input is not supported in this browser. Type your reply instead.");
      return;
    }
    if (listening || transcribing || submitting || complete) return;

    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    let finalTranscript = "";
    let latestInterim = "";

    recognition.onresult = (event: BrowserSpeechRecognitionResult) => {
      let finals = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res?.[0]?.transcript ?? "";
        if (res?.isFinal) {
          finals += piece;
        } else {
          interim += piece;
        }
      }
      finalTranscript = finals.trim();
      latestInterim = interim.trim();
      const combined = [finalTranscript, latestInterim].filter(Boolean).join(" ").trim();
      setInterimHeard(combined);
    };

    recognition.onerror = (event) => {
      setListening(false);
      setListenMode(null);
      setInterimHeard("");
      const code = event.error ?? "";
      if (code === "no-speech" || code === "aborted") {
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        toast.error(
          "Microphone access is blocked. Allow the mic in your browser, or type your reply.",
        );
        return;
      }
      if (canWhisper) {
        void runWhisperListen();
        return;
      }
      toast.message("Could not hear you. Tap to speak again or switch to typing.");
    };

    recognition.onend = () => {
      setListening(false);
      setListenMode(null);
      const utterance = (finalTranscript || latestInterim).trim();
      setInterimHeard("");
      if (utterance) {
        pendingVoiceSttPathRef.current = "browser";
        setHeard(utterance);
      }
    };

    setHeard("");
    setInterimHeard("");
    pendingVoiceSttPathRef.current = "browser";
    setListenMode("browser");
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setListenMode(null);
      if (canWhisper) {
        void runWhisperListen();
      }
    }
  }, [Recognition, canWhisper, complete, listening, runWhisperListen, submitting, transcribing]);

  const runListen = useCallback(() => {
    if (listening || transcribing || submitting || complete) return;
    stopPlayback();
    if (preferBrowserSpeech) {
      runBrowserSpeechListen();
    } else {
      void runWhisperListen();
    }
  }, [
    complete,
    listening,
    preferBrowserSpeech,
    runBrowserSpeechListen,
    runWhisperListen,
    stopPlayback,
    submitting,
    transcribing,
  ]);

  useLayoutEffect(() => {
    runListenRef.current = runListen;
  }, [runListen]);

  useLayoutEffect(() => {
    if (!voiceInputAvailable) return;
    registerIntakeListenStarter(() => {
      runListenRef.current();
    });
    return () => unregisterIntakeListenStarter();
  }, [voiceInputAvailable]);

  // If Talk mounted via user gesture and startIntakeListenIfGestured didn't fire yet, start listening right away.
  useEffect(() => {
    if (complete || !voiceInputAvailable) return;
    if (consumeIntakeTalkFromUserGesture()) {
      runListenRef.current();
    }
  }, [complete, voiceInputAvailable]);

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

    // Start prefetching server TTS the moment assistantMessage finishes streaming
    // (before the rest of the JSON and DB persistence complete).
    const onAssistantDone = (streamedAssistantText: string) => {
      const candidate = streamedAssistantText.trim();
      if (!candidate || !meta.voice?.ttsAvailable) return;
      ttsPrefetchRef.current?.prefetch.abort();
      const prefetch = prefetchIntakeTtsPlayback(token, candidate);
      if (prefetch) {
        ttsPrefetchRef.current = { text: candidate, prefetch };
      }
    };

    const turnPayload = {
      fromVoice: true as const,
      voiceSttPath,
      errorSurface: "toast" as const,
      onAssistantDone,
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
          ttsPrefetchRef.current?.prefetch.abort();
          ttsPrefetchRef.current = null;
          await speak(intakeCompleteSpeech());
        } else {
          const line = speechForTurn(result);
          let prefetch: IntakeTtsPrefetch | null = null;
          if (line && ttsPrefetchRef.current?.text === line) {
            prefetch = ttsPrefetchRef.current.prefetch;
          } else if (line && meta.voice?.ttsAvailable) {
            ttsPrefetchRef.current?.prefetch.abort();
            prefetch = prefetchIntakeTtsPlayback(token, line);
          }
          ttsPrefetchRef.current = null;

          if (line) {
            await speak(line, { prefetched: prefetch });
          }
        }
        if (!result.complete) {
          runListen();
        }
      } catch {
        ttsPrefetchRef.current?.prefetch.abort();
        ttsPrefetchRef.current = null;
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
        Voice input is not available in this browser. Type your reply below, or call the phone
        number your firm shared.
      </p>
    );
  }

  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex flex-col gap-3 rounded-2xl border border-navy-950/12 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <VoiceStatus
            listening={listening}
            transcribing={transcribing}
            speaking={speaking}
            submitting={submitting}
            listenMode={listenMode}
          />
          {interimHeard ? (
            <p className="text-sm italic text-navy-950">&ldquo;{interimHeard}&rdquo;</p>
          ) : null}
        </div>

        <VoiceControls
          listening={listening}
          speaking={speaking}
          submitting={submitting || transcribing}
          complete={complete}
          onListen={runListen}
          onStopListen={stopListening}
          onRepeat={() => {
            stopPlayback();
            const text = questions[0]
              ? formatQuestionForSpeech(questions[0])
              : intakeOpeningSpeech(
                  meta.firmName,
                  (meta.pendingQuestions?.length ?? 0) > 0,
                );
            void speak(text);
          }}
        />
      </div>

      {meta.voice?.phoneNumber && meta.voice.voicePin && (
        <p className="px-1 text-xs leading-relaxed text-ink-500">
          Prefer a phone call? Dial{" "}
          <a className="font-medium text-navy-950 underline-offset-2 hover:underline" href={`tel:${meta.voice.phoneNumber}`}>
            {meta.voice.phoneNumber}
          </a>{" "}
          and enter code{" "}
          <span className="font-mono font-medium text-navy-950">{meta.voice.voicePin}</span>.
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
  listenMode,
}: {
  listening: boolean;
  transcribing: boolean;
  speaking: boolean;
  submitting: boolean;
  listenMode: "whisper" | "browser" | null;
}) {
  let label = "Ready — tap the mic to talk";
  if (transcribing) label = "Transcribing what you said…";
  else if (submitting) label = "Thinking…";
  else if (speaking) label = "Speaking — tap mic anytime to reply";
  else if (listening) {
    label =
      listenMode === "whisper"
        ? "Listening — tap Send when finished"
        : "Listening — speak naturally…";
  }

  return (
    <div className="flex items-center gap-2 text-sm font-medium text-navy-950">
      {listening ? (
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-600 opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-600" />
        </span>
      ) : speaking || submitting || transcribing ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-navy-800" aria-hidden />
      ) : (
        <Mic className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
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
    <div className="flex shrink-0 items-center gap-2">
      {listening ? (
        <Button
          type="button"
          size="sm"
          className="h-9 bg-navy-950 hover:bg-navy-900"
          onClick={onStopListen}
          aria-label="Stop listening and send"
        >
          <MicOff className="mr-1.5 h-3.5 w-3.5" />
          Done
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          className="h-9 bg-navy-950 hover:bg-navy-900"
          disabled={complete || submitting}
          onClick={onListen}
          aria-label={
            speaking
              ? "Stop speaking and listen for your reply"
              : "Start speaking your answer"
          }
        >
          <Mic className="mr-1.5 h-3.5 w-3.5" />
          {speaking ? "Reply now" : "Speak"}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9"
        disabled={complete || submitting}
        onClick={onRepeat}
        aria-label="Repeat the current question aloud"
      >
        <Volume2 className="h-3.5 w-3.5" />
        <span className="sr-only sm:not-sr-only sm:ml-1.5">Repeat</span>
      </Button>
    </div>
  );
}