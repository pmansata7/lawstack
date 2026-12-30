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

    return { content };
  });
}
