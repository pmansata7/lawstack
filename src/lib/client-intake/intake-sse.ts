/**
 * Shared Server-Sent Events (SSE) encoding & parsing helpers for streaming
 * conversational intake turns.
 */

export type IntakeSseEventName = "delta" | "assistant_done" | "done" | "error";

export function formatIntakeSseEvent(event: IntakeSseEventName, payload: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export type IntakeSseHandlers<TDone> = {
  onDelta?: (text: string) => void;
  onAssistantDone?: (assistantMessage: string) => void;
  onDone?: (payload: TDone) => void;
  onError?: (error: { error: string; status?: number }) => void;
  signal?: AbortSignal;
};

/**
 * Parses an SSE stream from POST /api/public/intake/[token] or /api/cases/[id]/intake.
 * Returns the final `done` payload or throws on `error` / premature EOF / abort.
 */
export async function consumeIntakeSseStream<TDone>(
  body: ReadableStream<Uint8Array>,
  handlers: IntakeSseHandlers<TDone> = {},
): Promise<TDone> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const state: {
    donePayload?: TDone;
    streamError: { error: string; status?: number } | null;
  } = { streamError: null };

  const signal = handlers.signal;
  const onAbort = () => {
    void reader.cancel().catch(() => {});
  };
  if (signal) {
    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  }

  const dispatchBlock = (block: string) => {
    const trimmed = block.trim();
    if (!trimmed) return;
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === "delta" && typeof parsed.text === "string") {
      handlers.onDelta?.(parsed.text);
    } else if (eventName === "assistant_done" && typeof parsed.assistantMessage === "string") {
      handlers.onAssistantDone?.(parsed.assistantMessage);
    } else if (eventName === "done") {
      state.donePayload = parsed as TDone;
      handlers.onDone?.(state.donePayload);
    } else if (eventName === "error") {
      state.streamError = {
        error: typeof parsed.error === "string" ? parsed.error : "Could not save your answers",
        status: typeof parsed.status === "number" ? parsed.status : undefined,
      };
      handlers.onError?.(state.streamError);
    }
  };

  try {
    for (;;) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done || signal?.aborted) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        dispatchBlock(block);
      }
    }
    if (!signal?.aborted) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        dispatchBlock(buffer);
      }
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }

  if (signal?.aborted) {
    const abortErr = new Error("Turn interrupted.");
    abortErr.name = "AbortError";
    throw abortErr;
  }
  if (state.streamError) {
    const err = new Error(state.streamError.error) as Error & { status?: number };
    err.status = state.streamError.status;
    throw err;
  }
  if (state.donePayload === undefined) {
    throw new Error("The connection dropped before we could finish.");
  }
  return state.donePayload;
}
