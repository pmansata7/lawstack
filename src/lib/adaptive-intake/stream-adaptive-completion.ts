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
    const res = await provider.generateCompletion(messages, options);
    if (!res.content.trim()) {
      throw new Error("Model returned an empty response.");
    }
    return res;
  }

  let emittedAnyDelta = false;

  return withAiCompletionRetry(async () => {
    // If a prior attempt already streamed text to the client, do not duplicate deltas.
    if (emittedAnyDelta) {
      const res = await provider.generateCompletion(messages, options);
      if (!res.content.trim()) {
        throw new Error("Model returned an empty response.");
      }
      return res;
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

    if (!content.trim() && !emittedAnyDelta) {
      const fallback = await provider.generateCompletion(messages, options);
      if (fallback.content.trim()) {
        return fallback;
      }
      throw new Error("Model returned an empty response.");
    }

    return { content };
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
  const initial = parseAdaptiveTurnJson(input.rawContent);
  if (hasUsableAdaptiveTurn(initial)) {
    return initial;
  }

  const retryResult = await input.provider.generateCompletion(
    [
      ...input.messages,
      {
        role: "user",
        content:
          'Your previous response could not be read as valid JSON. Return ONLY a single valid JSON object matching the schema above, with "assistantMessage" first.',
      },
    ],
    {
      ...input.options,
      temperature: Math.min(input.options.temperature ?? 0.25, 0.2),
    },
  );

  const retried = parseAdaptiveTurnJson(retryResult.content);
  if (hasUsableAdaptiveTurn(retried)) {
    return retried;
  }

  throw new SyntaxError("Adaptive intake model returned an unreadable response.");
}
