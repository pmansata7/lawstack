"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Mic, MicOff, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { intakeAccessFetch } from "@/lib/client-intake/intake-access-client";
import type {
  IntakeMeta,
  IntakeQuestion,
  IntakeTranscriptEntry,
} from "@/components/client-intake/use-public-intake";
import { INTAKE_WELCOME_MESSAGE } from "@/lib/client-intake/transcript";
import {
  formatQuestionForSpeech,
  intakeCompleteSpeech,
  intakeOpeningSpeech,
  intakeSpeechCoversQuestion,
  resolveIntakeTurnSpeechForWeb,
  splitTextForSpeech,
} from "@/lib/client-intake/voice-speech";
import {
  playIntakeTts,
  prefetchIntakeTtsPlayback,
  stopIntakeAudioPlayback,
  type IntakeTtsPrefetch,
} from "@/lib/client-intake/intake-tts-playback";
import { unlockIntakeAudioFromGesture } from "@/lib/client-intake/intake-audio-unlock";
import {
  consumeIntakeTalkFromUserGesture,
  registerIntakeListenStarter,
  unregisterIntakeListenStarter,
} from "@/lib/client-intake/intake-talk-gesture";
import {
  VOICE_PANEL_BARGE_IN_CONFIG,
  computeRmsEnergy,
  createAdaptiveBargeInState,
  createListeningVadState,
  shouldPreferServerStt,
  stepAdaptiveBargeIn,
  stepListeningVad,
} from "@/lib/client-intake/voice-vad";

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
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function readAnalyserRms(
  analyser: AnalyserNode,
  floatSamples: Float32Array<ArrayBuffer>,
  byteSamples: Uint8Array<ArrayBuffer>,
): number {
  if (typeof analyser.getFloatTimeDomainData === "function") {
    analyser.getFloatTimeDomainData(floatSamples);
    return computeRmsEnergy(floatSamples);
  }
  analyser.getByteTimeDomainData(byteSamples);
  return computeRmsEnergy(byteSamples);
}

/**
 * Stops browser speech synthesis immediately across Chrome, Safari, and Firefox.
 * Calls `cancel()` directly first (calling `pause()` before `cancel()` can delay
 * cancellation on Safari/macOS), then unsticks paused queues with `resume()` + `cancel()`.
 */
function cancelBrowserSpeech(): void {
  if (typeof window === "undefined") return;
  const synth = window.speechSynthesis;
  if (!synth) return;
  try {
    synth.cancel();
  } catch {
    // Ignore cancel errors.
  }
  try {
    if (synth.paused) {
      synth.resume();
      synth.cancel();
    }
  } catch {
    // Ignore resume/cancel errors.
  }
}

function speechForTurn(result: {
  assistantMessage?: string | null;
  spokenMessage?: string | null;
  nextQuestions: IntakeQuestion[];
}): string | null {
  return resolveIntakeTurnSpeechForWeb({
    assistantMessage: result.assistantMessage,
    spokenMessage: result.spokenMessage,
    nextQuestion: result.nextQuestions[0] ?? null,
  });
}

export function PublicIntakeVoicePanel({
  token,
  meta,
  transcript,
  questions,
  complete,
  submitting,
  onSubmitTurn,
  onCancelTurn,
}: {
  token: string;
  meta: IntakeMeta;
  transcript?: IntakeTranscriptEntry[];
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
  onCancelTurn?: () => void;
}) {
  const Recognition = getSpeechRecognition();
  const hasMediaRecorder = canUseMediaRecorder();
  const [serverSttFallback, setServerSttFallback] = useState(false);
  const serverSttConfigured =
    Boolean(meta.voice?.sttAvailable ?? meta.voice?.ttsAvailable) && !serverSttFallback;
  // Prefer Cartesia ink-whisper / Whisper server STT (with VAD silence auto-stop)
  // over browser Web Speech Recognition so proper nouns and city names transcribe accurately.
  const preferServerStt = shouldPreferServerStt({
    sttAvailable: serverSttConfigured,
    hasMediaRecorder,
  });
  const canServerStt = preferServerStt;
  const voiceInputAvailable = canServerStt || Boolean(Recognition);

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [interimHeard, setInterimHeard] = useState("");
  const [listenMode, setListenMode] = useState<"whisper" | "browser" | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [micPermissionBlocked, setMicPermissionBlocked] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const recognitionRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const discardRecordingRef = useRef(false);
  const mountedRef = useRef(true);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micInitPromiseRef = useRef<Promise<{
    stream: MediaStream;
    analyser: AnalyserNode | null;
  }> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micSinkRef = useRef<GainNode | null>(null);
  const vadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bargeInTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  const playbackAbortRef = useRef<AbortController | null>(null);
  const speakingGenerationRef = useRef(0);
  const turnGenerationRef = useRef(0);
  const runListenRef = useRef<() => void>(() => {});
  const interruptAndListenRef = useRef<() => void>(() => {});
  const stopAllAndIdleRef = useRef<() => void>(() => {});
  const startTalkRef = useRef<() => void>(() => {});
  const pendingVoiceSttPathRef = useRef<"browser" | "whisper">("whisper");
  const ttsPrefetchRef = useRef<{ text: string; prefetch: IntakeTtsPrefetch } | null>(null);
  const earlySpeechRef = useRef<{
    turnGen: number;
    text: string;
    promise: Promise<boolean>;
  } | null>(null);
  const browserUtterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const voiceTurnInFlightRef = useRef(false);
  const listeningRef = useRef(false);
  const listenStartRef = useRef(0);
  const micPermissionBlockedRef = useRef(false);

  const updateListening = useCallback((value: boolean) => {
    listeningRef.current = value;
    setListening(value);
  }, []);

  const clearRecognitionRetryTimer = useCallback(() => {
    if (recognitionRetryTimerRef.current !== null) {
      clearTimeout(recognitionRetryTimerRef.current);
      recognitionRetryTimerRef.current = null;
    }
  }, []);

  const clearVadTimer = useCallback(() => {
    if (vadTimerRef.current !== null) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const clearBargeInTimer = useCallback(() => {
    if (bargeInTimerRef.current !== null) {
      clearInterval(bargeInTimerRef.current);
      bargeInTimerRef.current = null;
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    let ctx = audioContextRef.current;
    if (!ctx || ctx.state === "closed") {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          ctx = new AudioCtx();
          audioContextRef.current = ctx;
          analyserRef.current = null;
          analyserStreamRef.current = null;
        } else {
          ctx = null;
        }
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }, []);

  const attachAnalyser = useCallback(
    (ctx: AudioContext, stream: MediaStream): AnalyserNode | null => {
      if (
        analyserRef.current &&
        analyserStreamRef.current === stream &&
        ctx.state !== "closed"
      ) {
        return analyserRef.current;
      }
      try {
        micSourceRef.current?.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        micSinkRef.current?.disconnect();
      } catch {
        // Already disconnected.
      }
      micSourceRef.current = null;
      micSinkRef.current = null;
      analyserRef.current = null;
      analyserStreamRef.current = null;
      try {
        const source = ctx.createMediaStreamSource(stream);
        const node = ctx.createAnalyser();
        node.fftSize = 1024;
        node.smoothingTimeConstant = 0.25;
        // Route through a zero-gain sink so every browser keeps pulling the graph
        // (required for analyser data to update) without echoing the mic.
        const silentSink = ctx.createGain();
        silentSink.gain.value = 0;
        source.connect(node);
        node.connect(silentSink);
        silentSink.connect(ctx.destination);
        micSourceRef.current = source;
        micSinkRef.current = silentSink;
        analyserRef.current = node;
        analyserStreamRef.current = stream;
        return node;
      } catch {
        return null;
      }
    },
    [],
  );

  const getWarmMic = useCallback((): {
    stream: MediaStream;
    analyser: AnalyserNode | null;
  } | null => {
    const existing = mediaStreamRef.current;
    if (!existing || !existing.getAudioTracks().some((t) => t.readyState === "live")) {
      return null;
    }
    const ctx = ensureAudioContext();
    const analyser = ctx ? attachAnalyser(ctx, existing) : analyserRef.current;
    return { stream: existing, analyser };
  }, [attachAnalyser, ensureAudioContext]);

  const releaseMicResources = useCallback(() => {
    clearVadTimer();
    clearBargeInTimer();
    clearRecognitionRetryTimer();
    micInitPromiseRef.current = null;
    try {
      micSourceRef.current?.disconnect();
    } catch {
      // Already disconnected.
    }
    try {
      micSinkRef.current?.disconnect();
    } catch {
      // Already disconnected.
    }
    micSourceRef.current = null;
    micSinkRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    analyserRef.current = null;
    analyserStreamRef.current = null;
    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  }, [clearBargeInTimer, clearRecognitionRetryTimer, clearVadTimer]);

  /**
   * Acquires (or reuses) a single echo-cancelled mic stream + AnalyserNode while
   * Talk mode is active. Keeping it warm eliminates per-turn mic lag and powers
   * both VAD silence auto-stop and hands-free voice barge-in during TTS.
   */
  const ensureEchoCancelledMic = useCallback(async (): Promise<{
    stream: MediaStream;
    analyser: AnalyserNode | null;
  }> => {
    const warm = getWarmMic();
    if (warm) return warm;

    if (micInitPromiseRef.current) {
      return micInitPromiseRef.current;
    }

    // Create/resume the AudioContext synchronously so the Talk tap gesture can unlock it
    // before awaiting microphone permission.
    ensureAudioContext();

    const initPromise = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!mountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error("Voice panel unmounted");
        }
        micPermissionBlockedRef.current = false;
        setMicPermissionBlocked(false);
        mediaStreamRef.current = stream;
        const ctx = ensureAudioContext();
        const analyser = ctx ? attachAnalyser(ctx, stream) : analyserRef.current;
        return { stream, analyser };
      } catch (err) {
        const name = err && typeof err === "object" ? (err as { name?: string }).name : undefined;
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          micPermissionBlockedRef.current = true;
          if (mountedRef.current) setMicPermissionBlocked(true);
        }
        throw err;
      }
    })();

    micInitPromiseRef.current = initPromise;
    try {
      return await initPromise;
    } finally {
      if (micInitPromiseRef.current === initPromise) {
        micInitPromiseRef.current = null;
      }
    }
  }, [attachAnalyser, ensureAudioContext, getWarmMic]);

  const muteBrowserUtterances = useCallback(() => {
    const utterances = browserUtterancesRef.current;
    browserUtterancesRef.current = [];
    for (const utterance of utterances) {
      try {
        utterance.onstart = null;
        utterance.onend = null;
        utterance.onerror = null;
        utterance.volume = 0;
      } catch {
        // Ignore if the browser disallows mutating an active utterance.
      }
    }
  }, []);

  const stopPlayback = useCallback(() => {
    speakingGenerationRef.current += 1;
    clearBargeInTimer();
    // Mute and detach utterance callbacks BEFORE abort() so stale utterances are
    // silenced immediately and cannot enqueue follow-up chunks.
    muteBrowserUtterances();
    playbackAbortRef.current?.abort();
    playbackAbortRef.current = null;
    ttsPrefetchRef.current?.prefetch.abort();
    ttsPrefetchRef.current = null;
    stopIntakeAudioPlayback();
    cancelBrowserSpeech();
    setSpeaking(false);
  }, [clearBargeInTimer, muteBrowserUtterances]);

  const speakBrowser = useCallback(
    (text: string, signal: AbortSignal): Promise<void> => {
      return new Promise((resolve, reject) => {
        if (signal.aborted) {
          resolve();
          return;
        }
        const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
        if (!synth) {
          reject(new Error("No speech synthesis"));
          return;
        }
        const chunks = splitTextForSpeech(text);
        if (chunks.length === 0) {
          resolve();
          return;
        }

        muteBrowserUtterances();
        cancelBrowserSpeech();
        let index = 0;
        let settled = false;
        let begun = false;
        let startTimer: ReturnType<typeof setTimeout> | null = null;
        let voicesTimer: ReturnType<typeof setTimeout> | null = null;
        let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

        const clearTimers = () => {
          if (startTimer) {
            clearTimeout(startTimer);
            startTimer = null;
          }
          if (voicesTimer) {
            clearTimeout(voicesTimer);
            voicesTimer = null;
          }
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
        };
        const finish = () => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          synth.removeEventListener?.("voiceschanged", begin);
          clearTimers();
          browserUtterancesRef.current = [];
          resolve();
        };
        const fail = () => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          synth.removeEventListener?.("voiceschanged", begin);
          clearTimers();
          browserUtterancesRef.current = [];
          reject(new Error("speech failed"));
        };
        const onAbort = () => {
          if (settled) return;
          // Mark settled before cancelling so an `onend` fired by cancel() cannot
          // schedule the next chunk.
          settled = true;
          signal.removeEventListener("abort", onAbort);
          synth.removeEventListener?.("voiceschanged", begin);
          clearTimers();
          muteBrowserUtterances();
          cancelBrowserSpeech();
          resolve();
        };
        signal.addEventListener("abort", onAbort, { once: true });

        const pickVoice = () => {
          const voices = synth.getVoices?.() ?? [];
          return (
            voices.find(
              (voice) => voice.default && voice.lang?.toLowerCase().startsWith("en"),
            ) ??
            voices.find((voice) => voice.lang?.toLowerCase().startsWith("en-us")) ??
            voices.find((voice) => voice.lang?.toLowerCase().startsWith("en")) ??
            null
          );
        };

        const speakNext = () => {
          if (settled || signal.aborted) return;
          if (index >= chunks.length) {
            finish();
            return;
          }
          const chunk = chunks[index]!;
          const utterance = new SpeechSynthesisUtterance(chunk);
          index += 1;
          utterance.lang = "en-US";
          utterance.rate = 1.02;
          const voice = pickVoice();
          if (voice) utterance.voice = voice;
          // Keep a reference until playback finishes: Chrome garbage-collects
          // unreferenced utterances, which cuts speech off mid-sentence.
          browserUtterancesRef.current.push(utterance);

          let started = false;
          let chunkSettled = false;
          const clearChunkTimers = () => {
            if (startTimer) {
              clearTimeout(startTimer);
              startTimer = null;
            }
            if (watchdogTimer) {
              clearTimeout(watchdogTimer);
              watchdogTimer = null;
            }
          };
          const advance = () => {
            if (chunkSettled) return;
            chunkSettled = true;
            clearChunkTimers();
            speakNext();
          };
          utterance.onstart = () => {
            started = true;
            if (startTimer) {
              clearTimeout(startTimer);
              startTimer = null;
            }
            // Guard against Chromium's known bug where `onend` never fires after a chunk finishes.
            const maxChunkMs = Math.max(8_000, chunk.length * 140);
            watchdogTimer = setTimeout(() => {
              if (!settled && !chunkSettled && !synth.speaking && !synth.pending) {
                advance();
              }
            }, maxChunkMs);
          };
          utterance.onend = () => {
            advance();
          };
          utterance.onerror = (event) => {
            if (chunkSettled) return;
            chunkSettled = true;
            clearChunkTimers();
            const code = (event as { error?: string }).error;
            if (code === "interrupted" || code === "canceled") {
              finish();
              return;
            }
            fail();
          };

          startTimer = setTimeout(() => {
            if (!settled && !started && !synth.speaking && !synth.pending) {
              fail();
            }
          }, 4000);

          try {
            synth.speak(utterance);
          } catch {
            fail();
          }
        };

        const begin = () => {
          if (settled || begun) return;
          begun = true;
          if (voicesTimer) {
            clearTimeout(voicesTimer);
            voicesTimer = null;
          }
          speakNext();
        };

        if ((synth.getVoices?.() ?? []).length === 0) {
          // Chrome populates voices asynchronously; wait briefly instead of speaking silently.
          synth.addEventListener?.("voiceschanged", begin, { once: true });
          voicesTimer = setTimeout(begin, 600);
        } else {
          begin();
        }
      });
    },
    [muteBrowserUtterances],
  );

  const speak = useCallback(
    async (
      text: string,
      options?: { serverTts?: boolean; prefetched?: IntakeTtsPrefetch | null },
    ): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed) return false;

      const useServerTts = options?.serverTts ?? Boolean(meta.voice?.ttsAvailable);
      const generation = speakingGenerationRef.current + 1;
      speakingGenerationRef.current = generation;

      muteBrowserUtterances();
      playbackAbortRef.current?.abort();
      stopIntakeAudioPlayback();
      cancelBrowserSpeech();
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
            return false;
          }
          if (usedTts) return true;
        }
        if (generation !== speakingGenerationRef.current || abortController.signal.aborted) {
          return false;
        }
        await speakBrowser(trimmed, abortController.signal);
        return generation === speakingGenerationRef.current && !abortController.signal.aborted;
      } catch {
        if (generation === speakingGenerationRef.current && !abortController.signal.aborted) {
          toast.message("Could not play spoken reply. Read the text on screen.");
        }
        return false;
      } finally {
        if (generation === speakingGenerationRef.current) {
          setSpeaking(false);
          if (playbackAbortRef.current === abortController) {
            playbackAbortRef.current = null;
          }
        }
      }
    },
    [meta.voice?.ttsAvailable, muteBrowserUtterances, speakBrowser, token],
  );

  const stopListening = useCallback(
    (options?: { discard?: boolean }) => {
      listenStartRef.current += 1;
      clearVadTimer();
      clearRecognitionRetryTimer();
      if (options?.discard) {
        discardRecordingRef.current = true;
        setHeard("");
        const recognition = recognitionRef.current;
        recognitionRef.current = null;
        try {
          recognition?.abort?.();
        } catch {
          // Recognition may already be stopped.
        }
        const recorder = recorderRef.current;
        recorderRef.current = null;
        if (recorder && recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // Recorder may already be stopping.
          }
        }
      } else {
        try {
          recognitionRef.current?.stop();
        } catch {
          // Recognition may not be running.
        }
        const recorder = recorderRef.current;
        if (recorder && recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // Recorder may already be stopping.
          }
        }
      }
      updateListening(false);
      setListenMode(null);
      setInterimHeard("");
    },
    [clearRecognitionRetryTimer, clearVadTimer, updateListening],
  );

  // Clean up mic, audio, and in-flight requests when leaving Voice mode or unmounting.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRecordingRef.current = true;
      clearRecognitionRetryTimer();
      recognitionRef.current?.abort?.();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      transcribeAbortRef.current?.abort();
      muteBrowserUtterances();
      playbackAbortRef.current?.abort();
      ttsPrefetchRef.current?.prefetch.abort();
      stopIntakeAudioPlayback();
      cancelBrowserSpeech();
      releaseMicResources();
    };
  }, [clearRecognitionRetryTimer, muteBrowserUtterances, releaseMicResources]);

  const transcribeBlob = useCallback(
    async (
      blob: Blob,
      mimeType: string,
    ): Promise<
      | { status: "ok"; text: string }
      | { status: "aborted" }
      | { status: "no_speech" }
      | { status: "unavailable" }
      | { status: "error" }
    > => {
      transcribeAbortRef.current?.abort();
      const controller = new AbortController();
      transcribeAbortRef.current = controller;
      setTranscribing(true);
      try {
        const form = new FormData();
        const ext = mimeType.includes("mp4") ? "m4a" : "webm";
        form.append("audio", blob, `utterance.${ext}`);
        const res = await intakeAccessFetch(token, `/api/public/intake/${token}/voice/transcribe`, {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        if (!res.ok) {
          if (res.status === 422) return { status: "no_speech" };
          if (res.status === 503) return { status: "unavailable" };
          return { status: "error" };
        }
        const data = (await res.json()) as { text?: string };
        const text = data.text?.trim() ?? "";
        return text ? { status: "ok", text } : { status: "no_speech" };
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          return { status: "aborted" };
        }
        return { status: "error" };
      } finally {
        if (transcribeAbortRef.current === controller) {
          transcribeAbortRef.current = null;
          setTranscribing(false);
        }
      }
    },
    [token],
  );

  const reportMicError = useCallback((err: unknown) => {
    const name = err && typeof err === "object" ? (err as { name?: string }).name : undefined;
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      toast.error("No microphone was found on this device. Type your reply instead.");
      return;
    }
    toast.error(
      "Microphone access is blocked. Allow the mic in your browser, or type your reply.",
    );
  }, []);

  const runBrowserSpeechListenRef = useRef<() => void>(() => {});

  const runServerSttListen = useCallback(() => {
    if (listeningRef.current || complete) return;
    const startId = listenStartRef.current + 1;
    listenStartRef.current = startId;

    const startWithStream = (stream: MediaStream, analyser: AnalyserNode | null) => {
      if (startId !== listenStartRef.current || !mountedRef.current || complete) return;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      discardRecordingRef.current = false;
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        if (recorderRef.current !== recorder) return;
        recorderRef.current = null;
        clearVadTimer();
        updateListening(false);
        setListenMode(null);
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          return;
        }
        const blob = new Blob(chunks, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        if (blob.size < 200) {
          toast.message("Didn't catch any audio. Tap Speak or press Space to try again.");
          return;
        }
        void transcribeBlob(blob, blob.type).then((outcome) => {
          if (outcome.status === "aborted") return;
          if (outcome.status === "ok") {
            pendingVoiceSttPathRef.current = "whisper";
            setHeard(outcome.text);
            return;
          }
          if (outcome.status === "no_speech") {
            toast.message("Didn't catch any speech. Tap Speak or press Space to try again.");
            return;
          }
          if (outcome.status === "unavailable" && Recognition) {
            setServerSttFallback(true);
            toast.message("Switched to browser voice input. Tap Speak to continue.");
            return;
          }
          toast.message("Could not transcribe. Tap Speak to try again or type your reply.");
        });
      };

      setHeard("");
      setInterimHeard("");
      setListenMode("whisper");
      updateListening(true);
      recorder.start(250);

      // Automatic silence-based end-of-speech detection so server STT feels natural & hands-free.
      if (analyser) {
        const floatSamples = new Float32Array(analyser.fftSize);
        const byteSamples = new Uint8Array(analyser.fftSize);
        let vadState = createListeningVadState(Date.now());
        clearVadTimer();
        vadTimerRef.current = setInterval(() => {
          if (recorderRef.current !== recorder || recorder.state !== "recording") {
            clearVadTimer();
            return;
          }
          const rms = readAnalyserRms(analyser, floatSamples, byteSamples);
          setMicLevel(Math.min(1, rms * 8));
          const step = stepListeningVad(vadState, rms, Date.now());
          vadState = step.state;
          if (step.action === "stop_and_send") {
            clearVadTimer();
            if (recorder.state === "recording") {
              recorder.stop();
            }
          }
        }, 60);
      }
    };

    const warm = getWarmMic();
    if (warm) {
      try {
        startWithStream(warm.stream, warm.analyser);
      } catch (err) {
        if (startId !== listenStartRef.current) return;
        updateListening(false);
        setListenMode(null);
        if (Recognition) {
          runBrowserSpeechListenRef.current();
          return;
        }
        reportMicError(err);
      }
      return;
    }

    void ensureEchoCancelledMic()
      .then(({ stream, analyser }) => {
        try {
          startWithStream(stream, analyser);
        } catch (err) {
          if (startId !== listenStartRef.current || !mountedRef.current) return;
          updateListening(false);
          setListenMode(null);
          if (Recognition) {
            runBrowserSpeechListenRef.current();
            return;
          }
          reportMicError(err);
        }
      })
      .catch((err) => {
        if (startId !== listenStartRef.current || !mountedRef.current) return;
        updateListening(false);
        setListenMode(null);
        reportMicError(err);
      });
  }, [
    Recognition,
    clearVadTimer,
    complete,
    ensureEchoCancelledMic,
    getWarmMic,
    reportMicError,
    setServerSttFallback,
    transcribeBlob,
    updateListening,
  ]);

  const runBrowserSpeechListen = useCallback(() => {
    if (!Recognition) {
      if (canServerStt) {
        runServerSttListen();
        return;
      }
      toast.error("Voice input is not supported in this browser. Type your reply instead.");
      return;
    }
    if (listeningRef.current || complete) return;

    // Keep the echo-cancelled mic warm for hands-free barge-in during assistant replies.
    if (!micPermissionBlockedRef.current && !getWarmMic()) {
      void ensureEchoCancelledMic().catch(() => {});
    }

    clearRecognitionRetryTimer();
    listenStartRef.current += 1;
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
    recognitionRef.current = recognition;
    discardRecordingRef.current = false;
    const isCurrent = () => recognitionRef.current === recognition;

    let finalTranscript = "";
    let latestInterim = "";

    recognition.onresult = (event: BrowserSpeechRecognitionResult) => {
      if (!isCurrent()) return;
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
      if (!isCurrent()) return;
      recognitionRef.current = null;
      updateListening(false);
      setListenMode(null);
      setInterimHeard("");
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        return;
      }
      const code = event.error ?? "";
      if (code === "no-speech" || code === "aborted") {
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        micPermissionBlockedRef.current = true;
        setMicPermissionBlocked(true);
        toast.error(
          "Microphone access is blocked. Allow the mic in your browser, or type your reply.",
        );
        return;
      }
      if (canServerStt) {
        runServerSttListen();
        return;
      }
      toast.message("Could not hear you. Tap to speak again or switch to typing.");
    };

    recognition.onend = () => {
      if (!isCurrent()) return;
      recognitionRef.current = null;
      updateListening(false);
      setListenMode(null);
      setInterimHeard("");
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        return;
      }
      const utterance = (finalTranscript || latestInterim).trim();
      if (utterance) {
        pendingVoiceSttPathRef.current = "browser";
        setHeard(utterance);
      }
    };

    setHeard("");
    setInterimHeard("");
    pendingVoiceSttPathRef.current = "browser";
    setListenMode("browser");
    updateListening(true);

    const startRecognition = (allowRetry: boolean) => {
      if (!isCurrent() || complete) return;
      try {
        recognition.start();
      } catch {
        if (!isCurrent()) return;
        if (allowRetry) {
          // Chrome/Safari tear down an aborted recognition session asynchronously;
          // retry once after a short tick so interrupt -> listen does not fail.
          recognitionRetryTimerRef.current = setTimeout(() => {
            recognitionRetryTimerRef.current = null;
            startRecognition(false);
          }, 80);
          return;
        }
        recognitionRef.current = null;
        updateListening(false);
        setListenMode(null);
        if (canServerStt) {
          runServerSttListen();
        }
      }
    };

    startRecognition(true);
  }, [
    Recognition,
    canServerStt,
    clearRecognitionRetryTimer,
    complete,
    ensureEchoCancelledMic,
    getWarmMic,
    runServerSttListen,
    updateListening,
  ]);

  const runListen = useCallback(() => {
    if (listeningRef.current || complete) return;
    stopPlayback();
    ensureAudioContext();
    if (preferServerStt) {
      runServerSttListen();
    } else {
      runBrowserSpeechListen();
    }
  }, [
    complete,
    ensureAudioContext,
    preferServerStt,
    runBrowserSpeechListen,
    runServerSttListen,
    stopPlayback,
  ]);

  /**
   * Stops all active voice activity (listening, transcription, TTS playback, and
   * in-flight LLM turn) and returns to an idle Ready state without reopening the mic.
   */
  const stopAllAndIdle = useCallback(() => {
    turnGenerationRef.current += 1;
    voiceTurnInFlightRef.current = false;
    earlySpeechRef.current = null;
    stopPlayback();
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;
    setTranscribing(false);
    setHeard("");
    setInterimHeard("");
    onCancelTurn?.();
    stopListening({ discard: true });
    document.getElementById("intake-talk-panel")?.focus();
  }, [onCancelTurn, stopListening, stopPlayback]);

  /**
   * Immediately interrupts whatever the assistant is doing (TTS playback,
   * in-flight LLM streaming, or stale transcription) and opens the mic.
   */
  const interruptAndListen = useCallback(() => {
    if (complete) return;
    turnGenerationRef.current += 1;
    voiceTurnInFlightRef.current = false;
    earlySpeechRef.current = null;
    stopPlayback();
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;
    setTranscribing(false);
    setHeard("");
    setInterimHeard("");
    onCancelTurn?.();
    // Discard any capture already in progress, then open a fresh listener.
    stopListening({ discard: true });
    ensureAudioContext();
    if (preferServerStt) {
      runServerSttListen();
    } else {
      runBrowserSpeechListen();
    }
  }, [
    complete,
    ensureAudioContext,
    onCancelTurn,
    preferServerStt,
    runBrowserSpeechListen,
    runServerSttListen,
    stopListening,
    stopPlayback,
  ]);

  const promptSpeechText = useCallback(() => {
    const liveTranscript = transcript ?? meta.transcript ?? [];
    for (let i = liveTranscript.length - 1; i >= 0; i -= 1) {
      const entry = liveTranscript[i];
      const text = entry?.text?.trim();
      if (entry?.role === "assistant" && text && text !== INTAKE_WELCOME_MESSAGE) {
        if (!questions[0] || intakeSpeechCoversQuestion(text, questions[0].prompt)) {
          return text;
        }
        return `${text} ${formatQuestionForSpeech(questions[0])}`;
      }
    }
    if (questions[0]) return formatQuestionForSpeech(questions[0]);
    const hasPending =
      questions.length > 0 || (meta.pendingQuestions?.length ?? 0) > 0;
    return intakeOpeningSpeech(meta.firmName, hasPending);
  }, [meta.firmName, meta.pendingQuestions?.length, meta.transcript, questions, transcript]);

  /**
   * Entering Talk mode reads the current/opening question aloud first, then opens the
   * mic automatically. Starts inside the Talk tap gesture so audio + mic unlock cleanly.
   */
  const startTalkFromGesture = useCallback(() => {
    if (complete) return;
    unlockIntakeAudioFromGesture();
    void ensureEchoCancelledMic().catch(() => {});
    const gen = turnGenerationRef.current;
    const text = promptSpeechText();
    void (async () => {
      await speak(text);
      if (turnGenerationRef.current === gen && !complete) {
        runListenRef.current();
      }
    })();
  }, [complete, ensureEchoCancelledMic, promptSpeechText, speak]);

  useLayoutEffect(() => {
    runBrowserSpeechListenRef.current = runBrowserSpeechListen;
    runListenRef.current = runListen;
    interruptAndListenRef.current = interruptAndListen;
    stopAllAndIdleRef.current = stopAllAndIdle;
    startTalkRef.current = startTalkFromGesture;
  }, [
    interruptAndListen,
    runBrowserSpeechListen,
    runListen,
    startTalkFromGesture,
    stopAllAndIdle,
  ]);

  useLayoutEffect(() => {
    if (!voiceInputAvailable) return;
    registerIntakeListenStarter(() => {
      startTalkRef.current();
    });
    return () => unregisterIntakeListenStarter();
  }, [voiceInputAvailable]);

  useEffect(() => {
    if (complete || !voiceInputAvailable) return;
    if (consumeIntakeTalkFromUserGesture()) {
      startTalkRef.current();
    }
  }, [complete, voiceInputAvailable]);

  // Hands-free voice barge-in: while the assistant is speaking (or thinking), start
  // listening the instant the client speaks. Uses a single boolean dependency so
  // submitting -> speaking transitions do not reset the detector or grace window.
  const bargeInActive = (speaking || submitting) && !listening && !complete;
  useEffect(() => {
    clearBargeInTimer();
    if (!bargeInActive) return;

    let state = createAdaptiveBargeInState(Date.now());
    let armedAnalyser: AnalyserNode | null = null;
    let floatSamples = new Float32Array(1024);
    let byteSamples = new Uint8Array(1024);
    let lastResumeAttempt = 0;
    let reacquireAttempted = false;

    bargeInTimerRef.current = setInterval(() => {
      const ctx = audioContextRef.current;
      if (ctx && ctx.state === "suspended" && Date.now() - lastResumeAttempt > 500) {
        lastResumeAttempt = Date.now();
        void ctx.resume().catch(() => {});
      }
      const stream = analyserStreamRef.current;
      const streamAlive = Boolean(
        stream && stream.getAudioTracks().some((t) => t.readyState === "live"),
      );
      if (analyserRef.current && !streamAlive) {
        analyserRef.current = null;
        analyserStreamRef.current = null;
        armedAnalyser = null;
      }
      const analyser = analyserRef.current;
      if (!analyser) {
        if (!reacquireAttempted && !micPermissionBlockedRef.current && !micInitPromiseRef.current) {
          reacquireAttempted = true;
          void ensureEchoCancelledMic().catch(() => {});
        }
        return;
      }
      if (analyser !== armedAnalyser) {
        armedAnalyser = analyser;
        if (floatSamples.length !== analyser.fftSize) {
          floatSamples = new Float32Array(analyser.fftSize);
          byteSamples = new Uint8Array(analyser.fftSize);
        }
        state = createAdaptiveBargeInState(Date.now());
      }
      const rms = readAnalyserRms(analyser, floatSamples, byteSamples);
      const next = stepAdaptiveBargeIn(state, rms, Date.now(), VOICE_PANEL_BARGE_IN_CONFIG);
      state = next.state;
      if (next.triggered) {
        clearBargeInTimer();
        interruptAndListenRef.current();
      }
    }, 50);

    return () => clearBargeInTimer();
  }, [bargeInActive, clearBargeInTimer, ensureEchoCancelledMic]);

  // Keyboard shortcuts in Talk mode:
  // - Space: instant interrupt/listen/done without aiming for a button.
  // - Escape: discard recording or stop speaking/thinking and return to Ready.
  useEffect(() => {
    if (complete || !voiceInputAvailable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === "Escape") {
        if (listening || speaking || submitting || transcribing) {
          event.preventDefault();
          stopAllAndIdleRef.current();
        }
        return;
      }
      if (event.code !== "Space") {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      if (listening) {
        stopListening();
      } else if (speaking || submitting || transcribing) {
        interruptAndListenRef.current();
      } else {
        runListenRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [complete, listening, speaking, stopListening, submitting, transcribing, voiceInputAvailable]);

  useEffect(() => {
    if (!heard || submitting || transcribing || voiceTurnInFlightRef.current) return;

    const trimmed = heard.trim();
    if (trimmed.length < 2) {
      toast.message("Please speak a bit more.");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset stale partial transcript
      setHeard("");
      return;
    }

    setHeard("");
    voiceTurnInFlightRef.current = true;
    const turnGen = turnGenerationRef.current + 1;
    turnGenerationRef.current = turnGen;
    const voiceSttPath = pendingVoiceSttPathRef.current;

    const onAssistantDone = (streamedAssistantText: string) => {
      if (turnGenerationRef.current !== turnGen) return;
      const candidate = streamedAssistantText.trim();
      if (!candidate) return;
      ttsPrefetchRef.current?.prefetch.abort();
      ttsPrefetchRef.current = null;
      let prefetch: IntakeTtsPrefetch | null = null;
      if (meta.voice?.ttsAvailable) {
        prefetch = prefetchIntakeTtsPlayback(token, candidate);
        if (prefetch) {
          ttsPrefetchRef.current = { text: candidate, prefetch };
        }
      }
      // Read the reply aloud the moment it finishes streaming, while the rest of the
      // structured turn (follow-up questions/coverage) finishes on the server.
      const promise = speak(candidate, { prefetched: prefetch });
      earlySpeechRef.current = { turnGen, text: candidate, promise };
    };

    const turnPayload = {
      fromVoice: true as const,
      voiceSttPath,
      errorSurface: "toast" as const,
      onAssistantDone,
    };
    const questionsSnapshot = questions;

    void (async () => {
      let result;
      try {
        if (questionsSnapshot.length === 0) {
          result = await onSubmitTurn({ narrative: trimmed, ...turnPayload });
        } else {
          const q = questionsSnapshot[0];
          result = await onSubmitTurn({
            answer: { questionId: q.id, answer: trimmed },
            ...turnPayload,
          });
        }
      } catch (err) {
        if (turnGenerationRef.current === turnGen) {
          ttsPrefetchRef.current?.prefetch.abort();
          ttsPrefetchRef.current = null;
          voiceTurnInFlightRef.current = false;
          earlySpeechRef.current = null;
          stopPlayback();
        }
        if (isAbortError(err)) return;
        return;
      }

      // Release turn lock before TTS starts so an interrupt mid-speech submits immediately.
      if (turnGenerationRef.current === turnGen) {
        voiceTurnInFlightRef.current = false;
      } else {
        return;
      }

      const early =
        earlySpeechRef.current?.turnGen === turnGen ? earlySpeechRef.current : null;
      earlySpeechRef.current = null;
      ttsPrefetchRef.current = null;

      if (result.complete) {
        if (early) {
          await early.promise.catch(() => false);
        } else {
          await speak(intakeCompleteSpeech());
        }
        return;
      }

      const line = speechForTurn(result);
      if (early) {
        await early.promise.catch(() => false);
        if (turnGenerationRef.current !== turnGen) return;
        const nextQuestion = result.nextQuestions[0];
        if (
          nextQuestion &&
          !intakeSpeechCoversQuestion(early.text, nextQuestion.prompt)
        ) {
          // The streamed acknowledgement did not include the follow-up question.
          await speak(formatQuestionForSpeech(nextQuestion));
        }
      } else if (line) {
        await speak(line);
      }

      if (turnGenerationRef.current === turnGen && !result.complete) {
        runListenRef.current();
      }
    })();
  }, [
    heard,
    meta.voice?.ttsAvailable,
    onSubmitTurn,
    questions,
    speak,
    stopPlayback,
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

  const focusTalkPanel = () => {
    document.getElementById("intake-talk-panel")?.focus();
  };

  return (
    <div className="space-y-2.5" aria-live="polite">
      <div className="flex flex-col gap-3 rounded-2xl border border-navy-950/12 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <VoiceStatus
            listening={listening}
            transcribing={transcribing}
            speaking={speaking}
            submitting={submitting}
            listenMode={listenMode}
            micLevel={micLevel}
            micPermissionBlocked={micPermissionBlocked}
          />
          {interimHeard ? (
            <p className="text-sm italic text-navy-950">&ldquo;{interimHeard}&rdquo;</p>
          ) : null}
        </div>

        <VoiceControls
          listening={listening}
          speaking={speaking}
          busy={submitting || transcribing}
          complete={complete}
          onListen={() => {
            unlockIntakeAudioFromGesture();
            runListen();
            focusTalkPanel();
          }}
          onInterrupt={() => {
            interruptAndListen();
            focusTalkPanel();
          }}
          onStopListen={() => {
            stopListening();
            focusTalkPanel();
          }}
          onCancelListen={() => {
            stopListening({ discard: true });
            focusTalkPanel();
          }}
          onRepeat={() => {
            unlockIntakeAudioFromGesture();
            turnGenerationRef.current += 1;
            stopListening({ discard: true });
            stopPlayback();
            focusTalkPanel();
            void ensureEchoCancelledMic().catch(() => {});
            const gen = turnGenerationRef.current;
            void (async () => {
              await speak(promptSpeechText());
              if (turnGenerationRef.current === gen && !complete) {
                runListenRef.current();
              }
            })();
          }}
        />
      </div>

      <p className="px-1 text-[11px] text-ink-500">
        Space to speak, send, or interrupt · Esc to stop
      </p>

      {meta.voice?.phoneNumber && meta.voice.voicePin && (
        <p className="px-1 text-xs leading-relaxed text-ink-500">
          Prefer a phone call? Dial{" "}
          <a
            className="font-medium text-navy-950 underline-offset-2 hover:underline"
            href={`tel:${meta.voice.phoneNumber}`}
          >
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
  micLevel,
  micPermissionBlocked,
}: {
  listening: boolean;
  transcribing: boolean;
  speaking: boolean;
  submitting: boolean;
  listenMode: "whisper" | "browser" | null;
  micLevel: number;
  micPermissionBlocked: boolean;
}) {
  let label = "Ready — tap Speak or press Space";
  if (transcribing) label = "Transcribing — tap Interrupt to re-record";
  else if (submitting) {
    label = micPermissionBlocked
      ? "Thinking — tap Interrupt or press Space"
      : "Thinking — speak or tap Interrupt anytime";
  } else if (speaking) {
    label = micPermissionBlocked
      ? "Speaking — tap Interrupt or press Space"
      : "Speaking — just start talking to interrupt";
  } else if (listening) {
    label =
      listenMode === "whisper"
        ? "Listening — pause when finished, or tap Done"
        : "Listening — speak naturally…";
  }

  return (
    <div className="space-y-1.5">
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
      {listening && listenMode === "whisper" && (
        <div
          className="h-1 w-32 overflow-hidden rounded-full bg-navy-950/10"
          aria-hidden
        >
          <div
            className="h-full rounded-full bg-brand-600 transition-[width] duration-75"
            style={{ width: `${Math.max(8, Math.round(micLevel * 100))}%` }}
          />
        </div>
      )}
    </div>
  );
}

function VoiceControls({
  listening,
  speaking,
  busy,
  complete,
  onListen,
  onInterrupt,
  onStopListen,
  onCancelListen,
  onRepeat,
}: {
  listening: boolean;
  speaking: boolean;
  busy: boolean;
  complete: boolean;
  onListen: () => void;
  onInterrupt: () => void;
  onStopListen: () => void;
  onCancelListen: () => void;
  onRepeat: () => void;
}) {
  const canInterrupt = speaking || busy;

  return (
    <div className="flex shrink-0 items-center gap-2">
      {listening ? (
        <>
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            onClick={onCancelListen}
            aria-label="Cancel recording"
          >
            <X className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only sm:ml-1.5">Cancel</span>
          </Button>
        </>
      ) : canInterrupt ? (
        <>
          <Button
            type="button"
            size="sm"
            className="h-9 bg-navy-950 hover:bg-navy-900"
            disabled={complete}
            onClick={onInterrupt}
            aria-label="Interrupt and speak now"
          >
            <Mic className="mr-1.5 h-3.5 w-3.5" />
            Interrupt
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            disabled={complete || busy}
            onClick={onRepeat}
            aria-label="Repeat the current question aloud"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only sm:ml-1.5">Repeat</span>
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            size="sm"
            className="h-9 bg-navy-950 hover:bg-navy-900"
            disabled={complete}
            onClick={onListen}
            aria-label="Start speaking your answer"
          >
            <Mic className="mr-1.5 h-3.5 w-3.5" />
            Speak
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            disabled={complete || busy}
            onClick={onRepeat}
            aria-label="Repeat the current question aloud"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only sm:ml-1.5">Repeat</span>
          </Button>
        </>
      )}
    </div>
  );
}