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

function getPlaybackAudio(): HTMLAudioElement {
  return getIntakeAudioElement() ?? new Audio();
}

function resetAudioElement(audio: HTMLAudioElement): void {
  audio.pause();
  audio.muted = false;
  audio.volume = 1;
}

function clearAudioSource(audio: HTMLAudioElement, expectedUrl: string): void {
  audio.onended = null;
  audio.onerror = null;
  if (audio.src === expectedUrl) {
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      // Ignore load errors on a cleared element.
    }
  }
}

/** Immediately stops any audio currently playing through the shared intake element. */
export function stopIntakeAudioPlayback(): void {
  const audio = getIntakeAudioElement();
  if (!audio) return;
  audio.onended = null;
  audio.onerror = null;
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

  if (signal?.aborted) return "played";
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
  const url = URL.createObjectURL(blob);
  const audio = getPlaybackAudio();

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      clearAudioSource(audio, url);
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
      reject(err instanceof Error ? err : new Error("playback failed"));
    };
    const onAbort = () => finish();

    if (signal?.aborted) {
      finish();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    audio.onended = () => finish();
    audio.onerror = () => fail(new Error("playback failed"));
    resetAudioElement(audio);
    audio.src = url;

    const playPromise = audio.play();
    if (playPromise) {
      void playPromise
        .then(() => markIntakeAudioUnlocked())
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
  const mediaSource = new MediaSource();
  const objectUrl = URL.createObjectURL(mediaSource);
  const audio = getPlaybackAudio();

  let cleanedUp = false;
  let playPromise: Promise<void> | null = null;
  let abortListener: (() => void) | null = null;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (abortListener) signal?.removeEventListener("abort", abortListener);
    abortListener = null;
    if (mediaSource.readyState === "open") {
      try {
        mediaSource.endOfStream();
      } catch {
        // SourceBuffer may still be updating; the element is being torn down anyway.
      }
    }
    clearAudioSource(audio, objectUrl);
    URL.revokeObjectURL(objectUrl);
  };

  const playbackDone = new Promise<void>((resolve, reject) => {
    const onAbort = () => resolve();
    abortListener = onAbort;
    if (signal?.aborted) {
      resolve();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    audio.onended = () => {
      signal?.removeEventListener("abort", onAbort);
      abortListener = null;
      resolve();
    };
    audio.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      abortListener = null;
      reject(new Error("playback failed"));
    };
  });
  // Prevent unhandled rejections when playPromise rejects before playbackDone is awaited.
  void playbackDone.catch(() => {});

  const sourceOpen = new Promise<SourceBuffer>((resolve, reject) => {
    const onAbort = () => reject(new Error("Playback interrupted"));
    if (signal?.aborted) {
      reject(new Error("Playback interrupted"));
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    mediaSource.addEventListener(
      "sourceopen",
      () => {
        signal?.removeEventListener("abort", onAbort);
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
        signal?.removeEventListener("abort", onAbort);
        reject(new Error("MediaSource failed"));
      },
      { once: true },
    );
  });

  const startPlaybackOnce = () => {
    if (playPromise || signal?.aborted) return;
    playPromise = audio.play();
    if (playPromise) {
      void playPromise.then(() => markIntakeAudioUnlocked()).catch(() => {});
    } else {
      markIntakeAudioUnlocked();
    }
  };

  try {
    resetAudioElement(audio);
    audio.src = objectUrl;

    const sourceBuffer = await sourceOpen;
    if (signal?.aborted) return;

    await appendStreamToSourceBuffer(sourceBuffer, body, startPlaybackOnce, signal);
    if (signal?.aborted) return;

    if (mediaSource.readyState === "open") {
      try {
        mediaSource.endOfStream();
      } catch {
        // Ignore — playback can still complete with buffered data.
      }
    }

    startPlaybackOnce();
    if (playPromise) {
      await playPromise;
    }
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
): Promise<void> {
  const reader = body.getReader();
  const queue: Uint8Array[] = [];
  let pumping = false;
  let notifiedFirstChunk = false;
  let appendError: Error | null = null;

  const onAbort = () => {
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
    } catch (error) {
      pumping = false;
      appendError = error instanceof Error ? error : new Error("Could not buffer audio");
      void reader.cancel().catch(() => {});
    }
  };

  const onUpdateEnd = () => {
    pumping = false;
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
    const deadline = Date.now() + SOURCE_BUFFER_IDLE_MS;
    const check = () => {
      if (signal?.aborted || (!sourceBuffer.updating && queue.length === 0)) {
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        reject(new Error("SourceBuffer append timed out"));
        return;
      }
      sourceBuffer.addEventListener("updateend", check, { once: true });
    };
    check();
  });
}
