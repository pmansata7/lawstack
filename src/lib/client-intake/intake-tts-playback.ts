"use client";

import { intakeAccessFetch } from "@/lib/client-intake/intake-access-client";
import {
  getIntakeAudioElement,
  markIntakeAudioUnlocked,
} from "@/lib/client-intake/intake-audio-unlock";

export type IntakeTtsPrefetch = {
  response: Promise<Response>;
  abort: () => void;
};

export type PlayIntakeTtsOptions = {
  prefetched?: IntakeTtsPrefetch | null;
  signal?: AbortSignal;
};

type IntakePlaybackGlobal = typeof globalThis & {
  __lawstackIntakeAudioPlaybackSeq?: number;
  __lawstackIntakeActiveAudioElements?: Set<HTMLAudioElement>;
  __lawstackIntakeActiveStopCallbacks?: Set<() => void>;
};

let localPlaybackSeq = 0;
const localActiveAudioElements = new Set<HTMLAudioElement>();
const localActiveStopCallbacks = new Set<() => void>();

function playbackGlobal(): IntakePlaybackGlobal | null {
  if (typeof window === "undefined") return null;
  return window as unknown as IntakePlaybackGlobal;
}

function getActiveAudioSet(): Set<HTMLAudioElement> {
  const g = playbackGlobal();
  if (!g) return localActiveAudioElements;
  if (!g.__lawstackIntakeActiveAudioElements) {
    g.__lawstackIntakeActiveAudioElements = localActiveAudioElements;
  }
  return g.__lawstackIntakeActiveAudioElements;
}

function getActiveStopCallbacks(): Set<() => void> {
  const g = playbackGlobal();
  if (!g) return localActiveStopCallbacks;
  if (!g.__lawstackIntakeActiveStopCallbacks) {
    g.__lawstackIntakeActiveStopCallbacks = localActiveStopCallbacks;
  }
  return g.__lawstackIntakeActiveStopCallbacks;
}

function nextPlaybackSeq(): number {
  const g = playbackGlobal();
  const current = Math.max(localPlaybackSeq, g?.__lawstackIntakeAudioPlaybackSeq ?? 0);
  const next = current + 1;
  localPlaybackSeq = next;
  if (g) g.__lawstackIntakeAudioPlaybackSeq = next;
  return next;
}

function isCurrentPlaybackSeq(seq: number): boolean {
  const g = playbackGlobal();
  const current = Math.max(localPlaybackSeq, g?.__lawstackIntakeAudioPlaybackSeq ?? 0);
  return current === seq;
}

function getPlaybackAudio(): HTMLAudioElement {
  return getIntakeAudioElement() ?? new Audio();
}

function resetAudioElement(audio: HTMLAudioElement): void {
  audio.pause();
  audio.muted = false;
  audio.volume = 1;
}

function silenceAudioElement(audio: HTMLAudioElement): void {
  // Mute before pausing so any browser buffered-audio tail is silent immediately.
  audio.muted = true;
  audio.pause();
  audio.removeAttribute("src");
  audio.srcObject = null;
  try {
    audio.load();
  } catch {
    // Ignore load errors on a cleared element.
  }
}

function clearAudioSource(
  audio: HTMLAudioElement,
  expectedUrl: string,
  seq: number,
): void {
  if (isCurrentPlaybackSeq(seq) || audio.src === expectedUrl) {
    silenceAudioElement(audio);
  }
}

/** Immediately stops any audio currently playing through the shared intake element. */
export function stopIntakeAudioPlayback(): void {
  nextPlaybackSeq();
  const stopCallbacks = [...getActiveStopCallbacks()];
  getActiveStopCallbacks().clear();
  for (const stop of stopCallbacks) {
    try {
      stop();
    } catch {
      // Ignore individual stop callback errors.
    }
  }
  const targets = new Set<HTMLAudioElement>(getActiveAudioSet());
  const shared = getIntakeAudioElement();
  if (shared) targets.add(shared);
  for (const audio of targets) {
    audio.onended = null;
    audio.onerror = null;
    silenceAudioElement(audio);
  }
  getActiveAudioSet().clear();
}

export function prefetchIntakeTts(token: string, text: string): IntakeTtsPrefetch {
  const controller = new AbortController();
  const response = intakeAccessFetch(token, `/api/public/intake/${token}/voice/tts/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: controller.signal,
  });
  return {
    response,
    abort: () => controller.abort(),
  };
}

/** Begin TTS download without waiting for playback (e.g. right when assistantMessage finishes streaming). */
export function prefetchIntakeTtsPlayback(token: string, text: string): IntakeTtsPrefetch | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  return prefetchIntakeTts(token, trimmed);
}

export async function playIntakeTts(
  token: string,
  text: string,
  prefetchedOrOptions?: IntakeTtsPrefetch | PlayIntakeTtsOptions | null,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const isPrefetch =
    prefetchedOrOptions !== null &&
    prefetchedOrOptions !== undefined &&
    "response" in prefetchedOrOptions;
  const prefetched = isPrefetch
    ? prefetchedOrOptions
    : prefetchedOrOptions?.prefetched ?? null;
  const signal = isPrefetch ? undefined : prefetchedOrOptions?.signal;

  if (signal?.aborted) return true;

  const streamResult = await playIntakeTtsStream(token, trimmed, prefetched, signal);
  if (streamResult === "played") return true;
  if (streamResult === "failed" || signal?.aborted) return false;

  try {
    return await playIntakeTtsBuffered(token, trimmed, signal);
  } catch {
    return false;
  }
}

type StreamPlayResult = "played" | "retry_buffered" | "failed";

async function playIntakeTtsStream(
  token: string,
  text: string,
  prefetched?: IntakeTtsPrefetch | null,
  signal?: AbortSignal,
): Promise<StreamPlayResult> {
  const onAbortPrefetch = () => {
    prefetched?.abort();
  };
  if (prefetched && signal) {
    if (signal.aborted) {
      prefetched.abort();
      return "played";
    }
    signal.addEventListener("abort", onAbortPrefetch, { once: true });
  }

  let res: Response;
  try {
    res = prefetched
      ? await prefetched.response
      : await intakeAccessFetch(token, `/api/public/intake/${token}/voice/tts/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal,
        });
  } catch {
    if (signal?.aborted) return "played";
    return "retry_buffered";
  } finally {
    if (prefetched && signal) {
      signal.removeEventListener("abort", onAbortPrefetch);
    }
  }

  if (signal?.aborted) {
    void res.body?.cancel().catch(() => {});
    return "played";
  }
  if (!res.ok || !res.body) {
    // TTS is not configured or access is gone: both endpoints will fail, so skip
    // the extra buffered request and let the caller fall back to speech synthesis.
    if (res.status === 503 || res.status === 401 || res.status === 403) return "failed";
    return "retry_buffered";
  }

  try {
    if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported("audio/mpeg")) {
      try {
        await playMpegWithMediaSource(res.body, signal);
        return "played";
      } catch {
        if (signal?.aborted) return "played";
        return "retry_buffered";
      }
    }

    const blob = await res.blob();
    if (signal?.aborted) return "played";
    if (blob.size === 0) return "retry_buffered";
    try {
      await playAudioBlob(blob, signal);
      return "played";
    } catch {
      if (signal?.aborted) return "played";
      return "retry_buffered";
    }
  } catch {
    if (signal?.aborted) return "played";
    return "retry_buffered";
  }
}

async function playIntakeTtsBuffered(
  token: string,
  text: string,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted) return true;
  const res = await intakeAccessFetch(token, `/api/public/intake/${token}/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (signal?.aborted) return true;
  if (!res.ok) return false;
  const blob = await res.blob();
  if (signal?.aborted) return true;
  if (blob.size === 0) return false;
  await playAudioBlob(blob, signal);
  return true;
}

function playAudioBlob(blob: Blob, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  const seq = nextPlaybackSeq();
  const url = URL.createObjectURL(blob);
  const audio = getPlaybackAudio();
  getActiveAudioSet().add(audio);

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      getActiveStopCallbacks().delete(onAbort);
      signal?.removeEventListener("abort", onAbort);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      clearAudioSource(audio, url, seq);
      URL.revokeObjectURL(url);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (signal?.aborted || !isCurrentPlaybackSeq(seq)) {
        resolve();
        return;
      }
      reject(err instanceof Error ? err : new Error("playback failed"));
    };
    const onAbort = () => finish();
    const onEnded = () => finish();
    const onError = () => {
      if (signal?.aborted || !isCurrentPlaybackSeq(seq)) {
        finish();
        return;
      }
      fail(new Error("playback failed"));
    };

    if (signal?.aborted || !isCurrentPlaybackSeq(seq)) {
      finish();
      return;
    }
    getActiveStopCallbacks().add(onAbort);
    signal?.addEventListener("abort", onAbort, { once: true });
    audio.addEventListener("ended", onEnded, { once: true });
    audio.addEventListener("error", onError, { once: true });

    resetAudioElement(audio);
    audio.src = url;

    const playPromise = audio.play();
    if (playPromise) {
      void playPromise
        .then(() => {
          if (signal?.aborted || !isCurrentPlaybackSeq(seq)) {
            finish();
            return;
          }
          markIntakeAudioUnlocked();
        })
        .catch((err) => fail(err));
    } else {
      markIntakeAudioUnlocked();
    }
  });
}

/**
 * Progressive MP3 playback via MediaSource: begins calling `audio.play()` as soon as
 * the first chunk is appended rather than waiting for the full stream to finish downloading.
 */
async function playMpegWithMediaSource(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    void body.cancel().catch(() => {});
    return;
  }

  const seq = nextPlaybackSeq();
  const internalAbort = new AbortController();
  const stopSignal = internalAbort.signal;
  const triggerAbort = () => {
    if (!internalAbort.signal.aborted) {
      internalAbort.abort();
    }
  };
  if (signal) {
    signal.addEventListener("abort", triggerAbort, { once: true });
  }
  getActiveStopCallbacks().add(triggerAbort);

  const mediaSource = new MediaSource();
  const objectUrl = URL.createObjectURL(mediaSource);
  const audio = getPlaybackAudio();
  getActiveAudioSet().add(audio);

  let cleanedUp = false;
  let playPromise: Promise<void> | null = null;
  let activeSourceBuffer: SourceBuffer | null = null;
  let onEndedListener: (() => void) | null = null;
  let onErrorListener: (() => void) | null = null;
  let onAbortListener: (() => void) | null = null;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    getActiveStopCallbacks().delete(triggerAbort);
    signal?.removeEventListener("abort", triggerAbort);
    if (onAbortListener) {
      stopSignal.removeEventListener("abort", onAbortListener);
      onAbortListener = null;
    }
    if (onEndedListener) {
      audio.removeEventListener("ended", onEndedListener);
      onEndedListener = null;
    }
    if (onErrorListener) {
      audio.removeEventListener("error", onErrorListener);
      onErrorListener = null;
    }
    if (mediaSource.readyState === "open") {
      try {
        if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
          activeSourceBuffer?.abort();
        } else {
          mediaSource.endOfStream();
        }
      } catch {
        // SourceBuffer may still be updating or detached; element is being torn down anyway.
      }
    }
    clearAudioSource(audio, objectUrl, seq);
    URL.revokeObjectURL(objectUrl);
  };

  const playbackDone = new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      cleanup();
      resolve();
    };
    const onEnded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      const interrupted = stopSignal.aborted || !isCurrentPlaybackSeq(seq);
      cleanup();
      if (interrupted) {
        resolve();
      } else {
        reject(new Error("playback failed"));
      }
    };
    onAbortListener = onAbort;
    onEndedListener = onEnded;
    onErrorListener = onError;

    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
      cleanup();
      resolve();
      return;
    }
    stopSignal.addEventListener("abort", onAbort, { once: true });
    audio.addEventListener("ended", onEnded, { once: true });
    audio.addEventListener("error", onError, { once: true });
  });
  // Prevent unhandled rejections when playPromise rejects before playbackDone is awaited.
  void playbackDone.catch(() => {});

  const sourceOpen = new Promise<SourceBuffer>((resolve, reject) => {
    const onAbort = () => reject(new Error("Playback interrupted"));
    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
      reject(new Error("Playback interrupted"));
      return;
    }
    stopSignal.addEventListener("abort", onAbort, { once: true });
    mediaSource.addEventListener(
      "sourceopen",
      () => {
        stopSignal.removeEventListener("abort", onAbort);
        if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
          reject(new Error("Playback interrupted"));
          return;
        }
        try {
          resolve(mediaSource.addSourceBuffer("audio/mpeg"));
        } catch (e) {
          reject(e);
        }
      },
      { once: true },
    );
    mediaSource.addEventListener(
      "error",
      () => {
        stopSignal.removeEventListener("abort", onAbort);
        reject(new Error("MediaSource failed"));
      },
      { once: true },
    );
  });

  const startPlaybackOnce = () => {
    if (playPromise || stopSignal.aborted || !isCurrentPlaybackSeq(seq)) return;
    playPromise = audio.play();
    if (playPromise) {
      void playPromise
        .then(() => {
          if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
            cleanup();
            return;
          }
          markIntakeAudioUnlocked();
        })
        .catch(() => {});
    } else {
      markIntakeAudioUnlocked();
    }
  };

  try {
    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
      void body.cancel().catch(() => {});
      return;
    }
    resetAudioElement(audio);
    audio.src = objectUrl;

    const sourceBuffer = await sourceOpen;
    activeSourceBuffer = sourceBuffer;
    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) {
      void body.cancel().catch(() => {});
      return;
    }

    const appendedBytes = await appendStreamToSourceBuffer(
      sourceBuffer,
      body,
      startPlaybackOnce,
      stopSignal,
    );
    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) return;
    if (appendedBytes === 0) {
      throw new Error("Empty audio stream");
    }

    if (mediaSource.readyState === "open") {
      try {
        mediaSource.endOfStream();
      } catch {
        // Ignore — playback can still complete with buffered data.
      }
    }

    startPlaybackOnce();
    if (playPromise) {
      await Promise.race([playPromise, playbackDone]);
    }
    if (stopSignal.aborted || !isCurrentPlaybackSeq(seq)) return;
    await playbackDone;
  } finally {
    cleanup();
  }
}

async function appendStreamToSourceBuffer(
  sourceBuffer: SourceBuffer,
  body: ReadableStream<Uint8Array>,
  onFirstChunkAppended: () => void,
  signal?: AbortSignal,
): Promise<number> {
  const reader = body.getReader();
  const queue: Uint8Array[] = [];
  let pumping = false;
  let notifiedFirstChunk = false;
  let appendError: Error | null = null;
  let appendedBytes = 0;

  const onAbort = () => {
    queue.length = 0;
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  const pump = (): void => {
    if (signal?.aborted || pumping || queue.length === 0 || sourceBuffer.updating) return;
    pumping = true;
    const chunk = queue.shift();
    if (!chunk) {
      pumping = false;
      return;
    }
    try {
      sourceBuffer.appendBuffer(new Uint8Array(chunk));
      appendedBytes += chunk.byteLength;
    } catch (error) {
      pumping = false;
      appendError = error instanceof Error ? error : new Error("Could not buffer audio");
      void reader.cancel().catch(() => {});
    }
  };

  const onUpdateEnd = () => {
    pumping = false;
    if (signal?.aborted) return;
    if (!notifiedFirstChunk) {
      notifiedFirstChunk = true;
      onFirstChunkAppended();
    }
    pump();
  };

  sourceBuffer.addEventListener("updateend", onUpdateEnd);

  try {
    for (;;) {
      if (signal?.aborted || appendError) break;
      const { done, value } = await reader.read();
      if (done || signal?.aborted || appendError) break;
      if (value?.byteLength) {
        queue.push(value);
        pump();
      }
    }

    if (appendError) throw appendError;
    if (!signal?.aborted) {
      await waitForSourceBufferIdle(sourceBuffer, queue, signal);
    }
    return appendedBytes;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    sourceBuffer.removeEventListener("updateend", onUpdateEnd);
    reader.releaseLock();
  }
}

const SOURCE_BUFFER_IDLE_MS = 30_000;

function waitForSourceBufferIdle(
  sourceBuffer: SourceBuffer,
  queue: Uint8Array[],
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const deadline = Date.now() + SOURCE_BUFFER_IDLE_MS;

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      sourceBuffer.removeEventListener("updateend", check);
    };
    const done = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const onAbort = () => done();

    const check = () => {
      if (settled) return;
      if (signal?.aborted || (!sourceBuffer.updating && queue.length === 0)) {
        done();
        return;
      }
      if (Date.now() >= deadline) {
        fail(new Error("SourceBuffer append timed out"));
        return;
      }
      sourceBuffer.addEventListener("updateend", check, { once: true });
    };

    if (signal?.aborted) {
      done();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    check();
  });
}
