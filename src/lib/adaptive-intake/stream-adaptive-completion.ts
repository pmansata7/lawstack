import type { ChatMessage, CompletionOptions, IAiProvider } from "../ai/provider-config.ts";
import { withAiCompletionRetry } from "../ai/completion-retry.ts";
import { StreamingJsonStringFieldExtractor } from "../ai/stream-json-field.ts";
import {
  hasUsableAdaptiveTurn,
  parseAdaptiveTurnJson,
  type AdaptiveTurnParsed,
} from "./parse-adaptive-turn.ts";

export type AdaptiveStreamCallbacks = {
  onAssistantDelta?: (delta: string) => void;
  onAssistantComplete?: (assistantMessage: string) => void;
};

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const err = new Error("Turn interrupted.");
  err.name = "AbortError";
  throw err;
}

/**
 * Runs an adaptive intake LLM completion. When streaming callbacks are provided,
 * streams tokens from the provider and emits decoded `assistantMessage` deltas
 * in real time before the remaining structured JSON finishes generating.
 */
export async function generateAdaptiveCompletion(
  provider: IAiProvider,
  messages: ChatMessage[],
  options: CompletionOptions,
  streamCallbacks?: AdaptiveStreamCallbacks,
): Promise<{ content: string }> {
  const signal = options.signal;
  throwIfAborted(signal);

  if (!streamCallbacks?.onAssistantDelta && !streamCallbacks?.onAssistantComplete) {
    const res = await provider.generateCompletion(messages, options);
    throwIfAborted(signal);
    if (!res.content.trim()) {
      throw new Error("Model returned an empty response.");
    }
    return res;
  }

  let emittedAnyDelta = false;

  return withAiCompletionRetry(
    async () => {
      throwIfAborted(signal);

      // If a prior attempt already streamed text to the client, do not duplicate deltas.
      if (emittedAnyDelta) {
        const res = await provider.generateCompletion(messages, options);
        throwIfAborted(signal);
        if (!res.content.trim()) {
          throw new Error("Model returned an empty response.");
        }
        return res;
      }

      const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
        onDelta: (delta) => {
          if (signal?.aborted) return;
          emittedAnyDelta = true;
          streamCallbacks.onAssistantDelta?.(delta);
        },
        onComplete: (fullValue) => {
          if (signal?.aborted) return;
          streamCallbacks.onAssistantComplete?.(fullValue);
        },
      });

      let content = "";
      for await (const chunk of provider.streamCompletion(messages, options)) {
        throwIfAborted(signal);
        content += chunk;
        extractor.push(chunk);
      }

      throwIfAborted(signal);

      if (!content.trim()) {
        const fallback = await provider.generateCompletion(messages, options);
        throwIfAborted(signal);
        if (fallback.content.trim()) {
          if (!emittedAnyDelta) {
            extractor.push(fallback.content);
          }
          return fallback;
        }
        throw new Error("Model returned an empty response.");
      }

      return { content };
    },
    { signal },
  );
}

/**
 * Single non-streaming recovery retry when an adaptive turn returns empty or
 * unparseable output, reminding the model to respond with strict JSON only.
 */
export async function retryAdaptiveCompletionAsJson(
  provider: IAiProvider,
  messages: ChatMessage[],
  options: CompletionOptions,
): Promise<{ content: string }> {
  throwIfAborted(options.signal);
  const retryMessages: ChatMessage[] = [
    ...messages,
    {
      role: "user",
      content:
        'Your previous response could not be parsed as JSON. Respond ONLY with a single valid JSON object starting with {"assistantMessage": "..."} matching the required schema (no markdown fences, no commentary).',
    },
  ];
  return provider.generateCompletion(retryMessages, {
    ...options,
    temperature: Math.min(options.temperature ?? 0.25, 0.2),
    maxTokens: Math.max(options.maxTokens ?? 4096, 4096),
  });
}

/**
 * Parses an adaptive turn completion, retrying once with an explicit strict-JSON
 * nudge if the first output contained no usable fields, and throwing a SyntaxError
 * if both attempts remain unreadable (so callers never persist a broken turn).
 */
export async function parseOrRetryAdaptiveTurn(input: {
  provider: IAiProvider;
  messages: ChatMessage[];
  options: CompletionOptions;
  rawContent: string;
}): Promise<AdaptiveTurnParsed> {
  throwIfAborted(input.options.signal);
  const initial = parseAdaptiveTurnJson(input.rawContent);
  if (hasUsableAdaptiveTurn(initial)) {
    return initial;
  }

  const retryResult = await retryAdaptiveCompletionAsJson(
    input.provider,
    input.messages,
    input.options,
  );
  throwIfAborted(input.options.signal);

  const retried = parseAdaptiveTurnJson(retryResult.content);
  if (hasUsableAdaptiveTurn(retried)) {
    return retried;
  }

  throw new SyntaxError("Adaptive intake model returned an unreadable response.");
}
