import type { ChatMessage, CompletionOptions, IAiProvider } from "../ai/provider-config.ts";
import { withAiCompletionRetry } from "../ai/completion-retry.ts";
import { StreamingJsonStringFieldExtractor } from "../ai/stream-json-field.ts";

export type AdaptiveStreamCallbacks = {
  onAssistantDelta?: (delta: string) => void;
  onAssistantComplete?: (assistantMessage: string) => void;
};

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
  if (!streamCallbacks?.onAssistantDelta && !streamCallbacks?.onAssistantComplete) {
    return provider.generateCompletion(messages, options);
  }

  let emittedAnyDelta = false;

  return withAiCompletionRetry(async () => {
    // If a prior attempt already streamed text to the client, do not duplicate deltas.
    if (emittedAnyDelta) {
      return provider.generateCompletion(messages, options);
    }

    const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
      onDelta: (delta) => {
        emittedAnyDelta = true;
        streamCallbacks.onAssistantDelta?.(delta);
      },
      onComplete: (fullValue) => {
        streamCallbacks.onAssistantComplete?.(fullValue);
      },
    });

    let content = "";
    for await (const chunk of provider.streamCompletion(messages, options)) {
      content += chunk;
      extractor.push(chunk);
    }

    if (!content.trim()) {
      const fallback = await provider.generateCompletion(messages, options);
      if (fallback.content.trim() && !emittedAnyDelta) {
        extractor.push(fallback.content);
      }
      return fallback;
    }

    return { content };
  });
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
    maxTokens: Math.max(options.maxTokens ?? 4096, 4096),
  });
}
