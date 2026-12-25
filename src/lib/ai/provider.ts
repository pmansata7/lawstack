// ─── Pluggable AI Provider Abstraction ───────────────────────────────
// Supports OpenAI, OpenRouter, Anthropic Claude, and AWS Bedrock via a unified interface.
// Provider selection is driven by the org's AiSetting row.

import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { fromEnv } from "@aws-sdk/credential-providers";

export type AiProvider = "openai" | "openrouter" | "anthropic" | "bedrock";

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/** Suggested OpenRouter model IDs for litigation workflows (not on GLM-Legal). */
export const OPENROUTER_LEGAL_MODEL_SUGGESTIONS = [
  "anthropic/claude-opus-5.5",
  "anthropic/claude-fable-5.1",
  "anthropic/claude-sonnet-5.5",
  "anthropic/claude-haiku-5.5",
  "z-ai/glm-5.3-flash",
  "openai/gpt-6-astra",
] as const;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
}

export interface CompletionResult {
  content: string;
  usage?: { promptTokens: number; completionTokens: number };
}

export interface IAiProvider {
  name: AiProvider;
  generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult>;
  streamCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): AsyncGenerator<string>;
}

const NO_CUSTOM_TEMPERATURE_MODEL_RE =
  /claude-(?:opus|sonnet|haiku|fable|mythos)-5|\b(?:o1|o3|o4|gpt-5|gpt-6)/i;

const CLAUDE_5_THINKING_MODEL_RE =
  /claude-(?:opus|sonnet|haiku|fable|mythos)-5/i;

export function modelDisallowsCustomTemperature(model: string): boolean {
  return NO_CUSTOM_TEMPERATURE_MODEL_RE.test(model);
}

export function isClaude5ThinkingModel(model: string): boolean {
  return CLAUDE_5_THINKING_MODEL_RE.test(model);
}

export function buildOpenAIChatParams(
  providerName: AiProvider,
  model: string,
  messages: ChatMessage[],
  options?: CompletionOptions,
): Record<string, unknown> {
  const disallowTemp = modelDisallowsCustomTemperature(model);
  const isClaude5 = isClaude5ThinkingModel(model);
  const params: Record<string, unknown> = {
    model,
    messages,
  };

  if (!disallowTemp) {
    params.temperature = options?.temperature ?? 0.7;
  }

  if (options?.maxTokens !== undefined) {
    // Claude 5.x adaptive thinking shares max_tokens with the visible reply,
    // so small budgets (e.g. 2048) can exhaust tokens before emitting JSON.
    const effectiveMaxTokens = isClaude5
      ? Math.max(options.maxTokens, 8192)
      : options.maxTokens;
    if (providerName === "openai" && disallowTemp) {
      params.max_completion_tokens = effectiveMaxTokens;
    } else {
      params.max_tokens = effectiveMaxTokens;
    }
  }

  if (
    providerName === "openrouter" &&
    isClaude5 &&
    options?.temperature !== undefined &&
    options.temperature <= 0.3
  ) {
    // Keep structured JSON extraction turns fast on adaptive-thinking models.
    params.reasoning = { effort: "low" };
  }

  return params;
}

// ─── OpenAI Provider ──────────────────────────────────────────────────

export class OpenAIProvider implements IAiProvider {
  name: AiProvider;
  private client: OpenAI;
  private defaultModel: string;

  constructor(
    apiKey: string,
    model = "gpt-4o",
    options?: { baseURL?: string; providerName?: AiProvider },
  ) {
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://lawstack.app";
    const isOpenRouter = options?.baseURL === OPENROUTER_BASE_URL;
    this.client = new OpenAI({
      apiKey: apiKey.trim(),
      baseURL: options?.baseURL,
      ...(isOpenRouter
        ? {
            defaultHeaders: {
              "HTTP-Referer": siteUrl,
              "X-Title": "Lawstack",
            },
          }
        : {}),
    });
    this.name = options?.providerName ?? "openai";
    this.defaultModel = model.trim();
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const model = (options?.model ?? this.defaultModel).trim();
    const params = buildOpenAIChatParams(this.name, model, messages, options);
    const response = await this.client.chat.completions.create(
      params as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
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
    const model = (options?.model ?? this.defaultModel).trim();
    const params = {
      ...buildOpenAIChatParams(this.name, model, messages, options),
      stream: true,
    };
    const stream = await this.client.chat.completions.create(
      params as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming,
    );

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}

// ─── Anthropic Claude Provider ────────────────────────────────────────

export class AnthropicProvider implements IAiProvider {
  name: AiProvider = "anthropic";
  private client: Anthropic;
  private defaultModel: string;

  constructor(apiKey: string, model = "claude-sonnet-4-20250514") {
    this.client = new Anthropic({ apiKey: apiKey.trim() });
    this.defaultModel = model.trim();
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const model = (options?.model ?? this.defaultModel).trim();
    const disallowTemp = modelDisallowsCustomTemperature(model);
    const requestedMaxTokens = options?.maxTokens ?? 4096;
    const maxTokens = isClaude5ThinkingModel(model)
      ? Math.max(requestedMaxTokens, 8192)
      : requestedMaxTokens;
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const response = await this.client.messages.create({
      model,
      max_tokens: maxTokens,
      ...(disallowTemp ? {} : { temperature: options?.temperature ?? 0.7 }),
      system: systemMessage?.content,
      messages: userMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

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
    const model = (options?.model ?? this.defaultModel).trim();
    const disallowTemp = modelDisallowsCustomTemperature(model);
    const requestedMaxTokens = options?.maxTokens ?? 4096;
    const maxTokens = isClaude5ThinkingModel(model)
      ? Math.max(requestedMaxTokens, 8192)
      : requestedMaxTokens;
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const stream = this.client.messages.stream({
      model,
      max_tokens: maxTokens,
      ...(disallowTemp ? {} : { temperature: options?.temperature ?? 0.7 }),
      system: systemMessage?.content,
      messages: userMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

    for await (const chunk of stream) {
      if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
        yield chunk.delta.text;
      }
    }
  }
}

// ─── AWS Bedrock Provider ─────────────────────────────────────────────

export class BedrockProvider implements IAiProvider {
  name: AiProvider = "bedrock";
  private client: BedrockRuntimeClient;
  private defaultModel: string;

  constructor(
    apiKey?: string,
    model = "anthropic.claude-3-5-sonnet-20241022-v2:0",
  ) {
    this.client = new BedrockRuntimeClient({
      region: process.env.AWS_REGION ?? "us-east-1",
      credentials: fromEnv(),
    });
    this.defaultModel = model;
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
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

    const response = await this.client.send(command);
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

// ─── Provider Factory ─────────────────────────────────────────────────

export interface ResolvedEnvProviderConfig {
  provider: AiProvider;
  apiKey: string;
  model: string;
}

export function resolveEnvApiKey(
  provider: AiProvider,
  env: NodeJS.ProcessEnv = process.env,
): string {
  switch (provider) {
    case "openrouter":
      return env.OPENROUTER_API_KEY?.trim() ?? "";
    case "anthropic":
      return env.ANTHROPIC_API_KEY?.trim() ?? "";
    case "bedrock":
      return env.AWS_ACCESS_KEY_ID?.trim() && env.AWS_SECRET_ACCESS_KEY?.trim()
        ? env.AWS_ACCESS_KEY_ID.trim()
        : "";
    case "openai":
    default:
      return env.OPENAI_API_KEY?.trim() ?? "";
  }
}

export function defaultModelForProvider(provider: AiProvider): string {
  switch (provider) {
    case "openrouter":
      return "anthropic/claude-opus-5.5";
    case "anthropic":
      return "claude-sonnet-4-20250514";
    case "bedrock":
      return "anthropic.claude-3-5-sonnet-20241022-v2:0";
    case "openai":
    default:
      return "gpt-4o";
  }
}

function parseAiProvider(raw: string | undefined): AiProvider | null {
  const normalized = raw?.trim().toLowerCase();
  if (
    normalized === "openai" ||
    normalized === "openrouter" ||
    normalized === "anthropic" ||
    normalized === "bedrock"
  ) {
    return normalized;
  }
  return null;
}

/**
 * Resolves the active platform AI provider from server environment variables.
 * Honors AI_PROVIDER when its matching credentials are configured; otherwise
 * auto-detects whichever platform provider has credentials set so setting
 * OPENROUTER_API_KEY or ANTHROPIC_API_KEY without AI_PROVIDER does not send
 * an empty key to OpenAI.
 */
export function resolveEnvProviderConfig(
  env: NodeJS.ProcessEnv = process.env,
): ResolvedEnvProviderConfig | null {
  const explicitProvider = parseAiProvider(env.AI_PROVIDER);
  const envModel = env.AI_MODEL?.trim() || null;

  if (explicitProvider) {
    const apiKey = resolveEnvApiKey(explicitProvider, env);
    if (apiKey) {
      return {
        provider: explicitProvider,
        apiKey,
        model: envModel ?? defaultModelForProvider(explicitProvider),
      };
    }
  }

  const candidates: AiProvider[] = ["openai", "openrouter", "anthropic", "bedrock"];
  for (const candidate of candidates) {
    const apiKey = resolveEnvApiKey(candidate, env);
    if (apiKey) {
      return {
        provider: candidate,
        apiKey,
        model:
          !explicitProvider && envModel
            ? envModel
            : defaultModelForProvider(candidate),
      };
    }
  }

  return null;
}

export function createAiProvider(
  provider: AiProvider,
  apiKey: string,
  model?: string,
): IAiProvider {
  switch (provider) {
    case "openai":
      return new OpenAIProvider(apiKey, model);
    case "openrouter":
      return new OpenAIProvider(apiKey, model ?? defaultModelForProvider("openrouter"), {
        baseURL: OPENROUTER_BASE_URL,
        providerName: "openrouter",
      });
    case "anthropic":
      return new AnthropicProvider(apiKey, model);
    case "bedrock":
      return new BedrockProvider(apiKey, model);
    default:
      throw new Error(`Unknown AI provider: ${provider}`);
  }
}

export function getProviderFromEnv(): IAiProvider {
  const resolved = resolveEnvProviderConfig();
  if (resolved) {
    return createAiProvider(resolved.provider, resolved.apiKey, resolved.model);
  }

  const provider = parseAiProvider(process.env.AI_PROVIDER) ?? "openai";
  const apiKey = resolveEnvApiKey(provider);
  const model = process.env.AI_MODEL?.trim() || defaultModelForProvider(provider);

  return createAiProvider(provider, apiKey, model);
}
