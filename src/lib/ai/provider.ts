// ─── Pluggable AI Provider Abstraction ───────────────────────────────
// Supports OpenRouter, Anthropic Claude, and AWS Bedrock via a unified interface.
// SDKs are lazily imported on demand and cached per credential fingerprint so
// cold starts only load the active provider and warm instances reuse HTTP pools.

import type OpenAI from "openai";
import type Anthropic from "@anthropic-ai/sdk";
import type { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import {
  OPENROUTER_BASE_URL,
  buildOpenAIChatParams,
  defaultModelForProvider,
  getPlatformDefaultModel,
  getPlatformDefaultProvider,
  isClaude5ThinkingModel,
  modelDisallowsCustomTemperature,
  resolveEnvApiKey,
  resolvePlatformAiConfig,
  type AiProvider,
  type ChatMessage,
  type CompletionOptions,
  type CompletionResult,
  type IAiProvider,
} from "./provider-config.ts";
import { withAiCompletionRetry } from "./completion-retry.ts";

export * from "./provider-config.ts";

const MAX_CACHED_CLIENTS = 16;

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V): V {
  if (cache.size >= MAX_CACHED_CLIENTS && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
  return value;
}

const openAiClientCache = new Map<string, Promise<OpenAI>>();
const anthropicClientCache = new Map<string, Promise<Anthropic>>();
const bedrockClientCache = new Map<
  string,
  Promise<{
    client: BedrockRuntimeClient;
    InvokeModelCommand: typeof import("@aws-sdk/client-bedrock-runtime").InvokeModelCommand;
  }>
>();

function getCachedOpenAIClient(
  apiKey: string,
  baseURL: string,
): Promise<OpenAI> {
  const trimmedBaseURL = baseURL.trim();
  if (
    !trimmedBaseURL ||
    /^https?:\/\/api\.openai\.com(\/|$)/i.test(trimmedBaseURL)
  ) {
    throw new Error(
      "Direct OpenAI API access is disabled on Lawstack; use OpenRouter.",
    );
  }
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://lawstack.app";
  const isOpenRouter = trimmedBaseURL === OPENROUTER_BASE_URL;
  const cacheKey = `${apiKey}\0${trimmedBaseURL}\0${isOpenRouter ? siteUrl : ""}`;
  const existing = openAiClientCache.get(cacheKey);
  if (existing) return existing;

  const pending = import("openai")
    .then(({ default: OpenAIClient }) => {
      return new OpenAIClient({
        apiKey,
        baseURL: trimmedBaseURL,
        ...(isOpenRouter
          ? {
              defaultHeaders: {
                "HTTP-Referer": siteUrl,
                "X-Title": "Lawstack",
              },
            }
          : {}),
      });
    })
    .catch((error) => {
      openAiClientCache.delete(cacheKey);
      throw error;
    });

  return setBoundedCache(openAiClientCache, cacheKey, pending);
}

function getCachedAnthropicClient(apiKey: string): Promise<Anthropic> {
  const existing = anthropicClientCache.get(apiKey);
  if (existing) return existing;

  const pending = import("@anthropic-ai/sdk")
    .then(({ default: AnthropicClient }) => new AnthropicClient({ apiKey }))
    .catch((error) => {
      anthropicClientCache.delete(apiKey);
      throw error;
    });

  return setBoundedCache(anthropicClientCache, apiKey, pending);
}

function getCachedBedrockClient(options: {
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): Promise<{
  client: BedrockRuntimeClient;
  InvokeModelCommand: typeof import("@aws-sdk/client-bedrock-runtime").InvokeModelCommand;
}> {
  const cacheKey = `${options.region}\0${options.accessKeyId ?? ""}\0${options.secretAccessKey ?? ""}`;
  const existing = bedrockClientCache.get(cacheKey);
  if (existing) return existing;

  const pending = Promise.all([
    import("@aws-sdk/client-bedrock-runtime"),
    options.accessKeyId && options.secretAccessKey
      ? Promise.resolve(null)
      : import("@aws-sdk/credential-providers"),
  ])
    .then(([bedrockMod, credMod]) => {
      const client = new bedrockMod.BedrockRuntimeClient({
        region: options.region,
        credentials:
          options.accessKeyId && options.secretAccessKey
            ? {
                accessKeyId: options.accessKeyId,
                secretAccessKey: options.secretAccessKey,
              }
            : credMod!.fromEnv(),
      });
      return {
        client,
        InvokeModelCommand: bedrockMod.InvokeModelCommand,
      };
    })
    .catch((error) => {
      bedrockClientCache.delete(cacheKey);
      throw error;
    });

  return setBoundedCache(bedrockClientCache, cacheKey, pending);
}

// ─── OpenAI-Compatible Provider (OpenRouter) ──────────────────────────

export class OpenAIProvider implements IAiProvider {
  name: AiProvider;
  private apiKey: string;
  private baseURL: string;
  private defaultModel: string;

  constructor(
    apiKey: string,
    model = defaultModelForProvider("openrouter"),
    options?: { baseURL?: string; providerName?: AiProvider },
  ) {
    this.apiKey = apiKey.trim();
    this.baseURL = options?.baseURL?.trim() || OPENROUTER_BASE_URL;
    this.name = options?.providerName ?? "openrouter";
    this.defaultModel = model.trim();
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const client = await getCachedOpenAIClient(this.apiKey, this.baseURL);
    const model = (options?.model ?? this.defaultModel).trim();
    const params = buildOpenAIChatParams(this.name, model, messages, options);
    const response = await client.chat.completions.create(
      params as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
      options?.signal ? { signal: options.signal } : undefined,
    );

    return {
      content: response.choices[0]?.message?.content ?? "",
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
      },
    };
  }

  async *streamCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): AsyncGenerator<string> {
    const client = await getCachedOpenAIClient(this.apiKey, this.baseURL);
    const model = (options?.model ?? this.defaultModel).trim();
    const params = {
      ...buildOpenAIChatParams(this.name, model, messages, options),
      stream: true,
    };
    const stream = await client.chat.completions.create(
      params as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming,
      options?.signal ? { signal: options.signal } : undefined,
    );

    for await (const chunk of stream) {
      if (options?.signal?.aborted) break;
      const streamError = (
        chunk as unknown as {
          error?: { message?: string; code?: unknown; status?: unknown };
        }
      ).error;
      if (streamError) {
        const err = new Error(
          streamError.message || "AI stream returned an upstream error.",
        ) as Error & { code?: unknown; status?: unknown };
        if (streamError.code !== undefined) err.code = streamError.code;
        if (streamError.status !== undefined) err.status = streamError.status;
        throw err;
      }
      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}

// ─── Anthropic Claude Provider ────────────────────────────────────────

export class AnthropicProvider implements IAiProvider {
  name: AiProvider = "anthropic";
  private apiKey: string;
  private defaultModel: string;

  constructor(apiKey: string, model = "claude-sonnet-4-20250514") {
    this.apiKey = apiKey.trim();
    this.defaultModel = model.trim();
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const client = await getCachedAnthropicClient(this.apiKey);
    const model = (options?.model ?? this.defaultModel).trim();
    const disallowTemp = modelDisallowsCustomTemperature(model);
    const requestedMaxTokens = options?.maxTokens ?? 4096;
    const maxTokens = isClaude5ThinkingModel(model)
      ? Math.max(requestedMaxTokens, 8192)
      : requestedMaxTokens;
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const response = await client.messages.create(
      {
        model,
        max_tokens: maxTokens,
        ...(disallowTemp ? {} : { temperature: options?.temperature ?? 0.7 }),
        system: systemMessage?.content,
        messages: userMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      },
      options?.signal ? { signal: options.signal } : undefined,
    );

    const content = response.content
      .filter((c) => c.type === "text")
      .map((c) => ("text" in c ? c.text : ""))
      .join("");

    return {
      content,
      usage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
      },
    };
  }

  async *streamCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): AsyncGenerator<string> {
    const client = await getCachedAnthropicClient(this.apiKey);
    const model = (options?.model ?? this.defaultModel).trim();
    const disallowTemp = modelDisallowsCustomTemperature(model);
    const requestedMaxTokens = options?.maxTokens ?? 4096;
    const maxTokens = isClaude5ThinkingModel(model)
      ? Math.max(requestedMaxTokens, 8192)
      : requestedMaxTokens;
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const stream = client.messages.stream(
      {
        model,
        max_tokens: maxTokens,
        ...(disallowTemp ? {} : { temperature: options?.temperature ?? 0.7 }),
        system: systemMessage?.content,
        messages: userMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      },
      options?.signal ? { signal: options.signal } : undefined,
    );

    for await (const chunk of stream) {
      if (options?.signal?.aborted) break;
      if (
        chunk.type === "content_block_delta" &&
        chunk.delta.type === "text_delta"
      ) {
        yield chunk.delta.text;
      }
    }
  }
}

// ─── AWS Bedrock Provider ─────────────────────────────────────────────

export class BedrockProvider implements IAiProvider {
  name: AiProvider = "bedrock";
  private region: string;
  private accessKeyId?: string;
  private secretAccessKey?: string;
  private defaultModel: string;

  constructor(
    apiKey?: string,
    model = "anthropic.claude-3-5-sonnet-20241022-v2:0",
    options?: {
      accessKeyId?: string;
      secretAccessKey?: string;
      region?: string;
    },
  ) {
    this.accessKeyId = options?.accessKeyId?.trim() || apiKey?.trim();
    this.secretAccessKey = options?.secretAccessKey?.trim();
    this.region = options?.region?.trim() || process.env.AWS_REGION || "us-east-1";
    this.defaultModel = model;
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const { client, InvokeModelCommand } = await getCachedBedrockClient({
      region: this.region,
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
    });
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const body = JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: options?.maxTokens ?? 4096,
      temperature: options?.temperature ?? 0.7,
      system: systemMessage?.content,
      messages: userMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const command = new InvokeModelCommand({
      modelId: options?.model ?? this.defaultModel,
      body,
      contentType: "application/json",
    });

    const response = await client.send(
      command,
      options?.signal ? { abortSignal: options.signal } : undefined,
    );
    const responseBody = JSON.parse(
      new TextDecoder().decode(response.body),
    ) as {
      content: Array<{ type: string; text: string }>;
      usage: { input_tokens: number; output_tokens: number };
    };

    const content = responseBody.content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("");

    return {
      content,
      usage: {
        promptTokens: responseBody.usage?.input_tokens ?? 0,
        completionTokens: responseBody.usage?.output_tokens ?? 0,
      },
    };
  }

  async *streamCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): AsyncGenerator<string> {
    // Bedrock streaming would use InvokeModelWithResponseStreamCommand
    // For now, fall back to non-streaming
    const result = await this.generateCompletion(messages, options);
    yield result.content;
  }
}

export function createAiProvider(
  provider: AiProvider,
  apiKey: string,
  model?: string,
  options?: {
    awsSecretAccessKey?: string;
    awsRegion?: string;
  },
): IAiProvider {
  let base: IAiProvider;
  switch (provider) {
    case "openrouter":
      base = new OpenAIProvider(apiKey, model ?? defaultModelForProvider("openrouter"), {
        baseURL: OPENROUTER_BASE_URL,
        providerName: "openrouter",
      });
      break;
    case "anthropic":
      base = new AnthropicProvider(apiKey, model);
      break;
    case "bedrock":
      base = new BedrockProvider(apiKey, model, {
        accessKeyId: apiKey,
        secretAccessKey: options?.awsSecretAccessKey,
        region: options?.awsRegion,
      });
      break;
    default:
      throw new Error(`Unknown AI provider: ${provider}`);
  }
  return wrapProviderWithCompletionRetry(base);
}

function wrapProviderWithCompletionRetry(provider: IAiProvider): IAiProvider {
  return {
    name: provider.name,
    generateCompletion(messages, options) {
      return withAiCompletionRetry(
        () => provider.generateCompletion(messages, options),
        { signal: options?.signal },
      );
    },
    streamCompletion(messages, options) {
      return provider.streamCompletion(messages, options);
    },
  };
}

export function getProviderFromEnv(): IAiProvider {
  const resolved = resolvePlatformAiConfig({});
  if (resolved) {
    return createAiProvider(
      resolved.provider,
      resolveEnvApiKey(resolved.provider),
      resolved.model,
    );
  }

  const provider = getPlatformDefaultProvider();
  const apiKey = resolveEnvApiKey(provider);
  const model = getPlatformDefaultModel(provider);

  return createAiProvider(provider, apiKey, model);
}
