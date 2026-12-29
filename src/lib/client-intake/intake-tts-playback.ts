"use client";

export type IntakeTtsPrefetch = {
  response: Promise<Response>;
  abort: () => void;
};

export function prefetchIntakeTts(token: string, text: string): IntakeTtsPrefetch {
  const controller = new AbortController();
  const response = fetch(`/api/public/intake/${token}/voice/tts/stream`, {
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

/** Begin TTS download without waiting for playback (e.g. right after a turn response). */
export function prefetchIntakeTtsPlayback(token: string, text: string): IntakeTtsPrefetch | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  return prefetchIntakeTts(token, trimmed);
}

export async function playIntakeTts(
  token: string,
  text: string,
  prefetched?: IntakeTtsPrefetch | null,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const streamResult = await playIntakeTtsStream(token, trimmed, prefetched);
  if (streamResult === "played") return true;
  if (streamResult === "failed") return false;

  try {
    return await playIntakeTtsBuffered(token, trimmed);
  } catch {
    return false;
  }
}

type StreamPlayResult = "played" | "retry_buffered" | "failed";

async function playIntakeTtsStream(
  token: string,
  text: string,
  prefetched?: IntakeTtsPrefetch | null,
): Promise<StreamPlayResult> {
  let res: Response;
  try {
    res = prefetched
      ? await prefetched.response
      : await fetch(`/api/public/intake/${token}/voice/tts/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
  } catch {
    return "retry_buffered";
  }

  if (!res.ok || !res.body) return "retry_buffered";

  try {
    if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported("audio/mpeg")) {
      await playMpegWithMediaSource(res.body);
      return "played";
    }

    const blob = await res.blob();
    if (blob.size === 0) return "failed";
    await playAudioBlob(blob);
    return "played";
  } catch {
    return "failed";
  }
}

async function playIntakeTtsBuffered(token: string, text: string): Promise<boolean> {
  const res = await fetch(`/api/public/intake/${token}/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  await playAudioBlob(blob);
  return true;
}

function playAudioBlob(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  return new Promise((resolve, reject) => {
    audio.onended = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("playback failed"));
    };
    void audio.play().catch(reject);
  });
}

async function playMpegWithMediaSource(body: ReadableStream<Uint8Array>): Promise<void> {
  const mediaSource = new MediaSource();
  const objectUrl = URL.createObjectURL(mediaSource);
  const audio = new Audio(objectUrl);

  const playbackDone = new Promise<void>((resolve, reject) => {
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("playback failed"));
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

  try {
    const sourceBuffer = await sourceOpen;
    await appendStreamToSourceBuffer(sourceBuffer, body);

    if (mediaSource.readyState === "open") {
      mediaSource.endOfStream();
    }

    await audio.play();
    await playbackDone;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function appendStreamToSourceBuffer(
  sourceBuffer: SourceBuffer,
  body: ReadableStream<Uint8Array>,
): Promise<void> {
  const reader = body.getReader();
  const queue: Uint8Array[] = [];
  let pumping = false;

  const pump = (): void => {
    if (pumping || queue.length === 0 || sourceBuffer.updating) return;
    pumping = true;
    const chunk = queue.shift();
    if (!chunk) {
      pumping = false;
      return;
    }
    sourceBuffer.appendBuffer(new Uint8Array(chunk));
  };

  sourceBuffer.addEventListener("updateend", () => {
    pumping = false;
    pump();
  });

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value?.byteLength) {
      queue.push(value);
      pump();
    }
  }

  await waitForSourceBufferIdle(sourceBuffer, queue);
}

const SOURCE_BUFFER_IDLE_MS = 30_000;

function waitForSourceBufferIdle(
  sourceBuffer: SourceBuffer,
  queue: Uint8Array[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + SOURCE_BUFFER_IDLE_MS;
    const check = () => {
      if (!sourceBuffer.updating && queue.length === 0) {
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