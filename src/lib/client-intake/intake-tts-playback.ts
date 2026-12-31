"use client";

import { intakeAccessFetch } from "@/lib/client-intake/intake-access-client";

export type IntakeTtsPrefetch = {
  response: Promise<Response>;
  abort: () => void;
};

export type PlayIntakeTtsOptions = {
  prefetched?: IntakeTtsPrefetch | null;
  signal?: AbortSignal;
};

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
  if (!res.ok || !res.body) return "retry_buffered";

  try {
    if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported("audio/mpeg")) {
      await playMpegWithMediaSource(res.body, signal);
      return "played";
    }

    const blob = await res.blob();
    if (signal?.aborted) return "played";
    if (blob.size === 0) return "failed";
    await playAudioBlob(blob, signal);
    return "played";
  } catch {
    if (signal?.aborted) return "played";
    return "failed";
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
  await playAudioBlob(blob, signal);
  return true;
}

function playAudioBlob(blob: Blob, signal?: AbortSignal): Promise<void> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      URL.revokeObjectURL(url);
    };
    const onAbort = () => {
      audio.pause();
      audio.src = "";
      cleanup();
      resolve();
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error("playback failed"));
    };
    void audio.play().catch((err) => {
      cleanup();
      reject(err);
    });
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
  const audio = new Audio(objectUrl);

  let settled = false;
  let playPromise: Promise<void> | null = null;

  const playbackDone = new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      if (settled) return;
      settled = true;
      audio.pause();
      audio.src = "";
      resolve();
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    audio.onended = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    audio.onerror = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("playback failed"));
    };
  });

  const sourceOpen = new Promise<SourceBuffer>((resolve, reject) => {
    mediaSource.addEventListener(
      "sourceopen",
      () => {
        try {
          resolve(mediaSource.addSourceBuffer("audio/mpeg"));
        } catch (e) {
          reject(e);
        }
      },
      { once: true },
    );
    mediaSource.addEventListener("error", () => reject(new Error("MediaSource failed")), {
      once: true,
    });
  });

  const startPlaybackOnce = () => {
    if (playPromise || signal?.aborted) return;
    playPromise = audio.play();
    // Avoid unhandled rejection if play() rejects while appending; awaited below.
    playPromise.catch(() => {});
  };

  try {
    const sourceBuffer = await sourceOpen;
    if (signal?.aborted) return;

    await appendStreamToSourceBuffer(sourceBuffer, body, startPlaybackOnce, signal);
    if (signal?.aborted) return;

    if (mediaSource.readyState === "open") {
      mediaSource.endOfStream();
    }

    startPlaybackOnce();
    if (playPromise) {
      await playPromise;
    }
    await playbackDone;
  } finally {
    audio.pause();
    audio.src = "";
    URL.revokeObjectURL(objectUrl);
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
    sourceBuffer.appendBuffer(new Uint8Array(chunk));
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
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done || signal?.aborted) break;
      if (value?.byteLength) {
        queue.push(value);
        pump();
      }
    }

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