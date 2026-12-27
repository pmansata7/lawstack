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
      process.env.NEXT_PUBLIC_SITE_URL ?? "https://lawstack.app";
    const isOpenRouter = options?.baseURL === OPENROUTER_BASE_URL;
    this.client = new OpenAI({
      apiKey,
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
    this.defaultModel = model;
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const response = await this.client.chat.completions.create({
      model: options?.model ?? this.defaultModel,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens,
    });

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
    const stream = await this.client.chat.completions.create({
      model: options?.model ?? this.defaultModel,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens,
      stream: true,
    });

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
    this.client = new Anthropic({ apiKey });
    this.defaultModel = model;
  }

  async generateCompletion(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<CompletionResult> {
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const response = await this.client.messages.create({
      model: options?.model ?? this.defaultModel,
      max_tokens: options?.maxTokens ?? 4096,
      temperature: options?.temperature ?? 0.7,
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
    const systemMessage = messages.find((m) => m.role === "system");
    const userMessages = messages.filter((m) => m.role !== "system");

    const stream = this.client.messages.stream({
      model: options?.model ?? this.defaultModel,
      max_tokens: options?.maxTokens ?? 4096,
      temperature: options?.temperature ?? 0.7,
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
    options?: {
      accessKeyId?: string;
      secretAccessKey?: string;
      region?: string;
    },
  ) {
    const accessKeyId = options?.accessKeyId?.trim() || apiKey?.trim();
    const secretAccessKey = options?.secretAccessKey?.trim();
    this.client = new BedrockRuntimeClient({
      region: options?.region?.trim() || process.env.AWS_REGION || "us-east-1",
      credentials:
        accessKeyId && secretAccessKey
          ? { accessKeyId, secretAccessKey }
          : fromEnv(),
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

// ─── Provider Factory & Platform Credentials ──────────────────────────

const VALID_AI_PROVIDERS = new Set<AiProvider>([
  "openai",
  "openrouter",
  "anthropic",
  "bedrock",
]);

export function isValidAiProvider(value: unknown): value is AiProvider {
  return (
    typeof value === "string" && VALID_AI_PROVIDERS.has(value as AiProvider)
  );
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
      return env.AWS_ACCESS_KEY_ID?.trim() ?? "";
    case "openai":
    default:
      return env.OPENAI_API_KEY?.trim() ?? "";
  }
}

export function hasPlatformCredentialsForProvider(
  provider: AiProvider,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  switch (provider) {
    case "openrouter":
      return Boolean(env.OPENROUTER_API_KEY?.trim());
    case "anthropic":
      return Boolean(env.ANTHROPIC_API_KEY?.trim());
    case "bedrock":
      return Boolean(
        env.AWS_ACCESS_KEY_ID?.trim() && env.AWS_SECRET_ACCESS_KEY?.trim(),
      );
    case "openai":
    default:
      return Boolean(env.OPENAI_API_KEY?.trim());
  }
}

export function getPlatformDefaultProvider(
  env: NodeJS.ProcessEnv = process.env,
): AiProvider {
  const configured = env.AI_PROVIDER?.trim().toLowerCase();
  if (isValidAiProvider(configured)) {
    return configured;
  }
  return "openai";
}

export function getPlatformDefaultModel(
  provider?: AiProvider,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const effectiveProvider = provider ?? getPlatformDefaultProvider(env);
  const envModel = env.AI_MODEL?.trim();
  if (envModel && (!provider || provider === getPlatformDefaultProvider(env))) {
    return envModel;
  }
  return defaultModelForProvider(effectiveProvider);
}

export function hasPlatformAiCredentials(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const defaultProvider = getPlatformDefaultProvider(env);
  if (hasPlatformCredentialsForProvider(defaultProvider, env)) {
    return true;
  }
  if (!env.AI_PROVIDER?.trim()) {
    return (
      hasPlatformCredentialsForProvider("openai", env) ||
      hasPlatformCredentialsForProvider("openrouter", env) ||
      hasPlatformCredentialsForProvider("anthropic", env) ||
      hasPlatformCredentialsForProvider("bedrock", env)
    );
  }
  return false;
}

export interface OrgAiRoutingRecord {
  provider: string;
  model: string;
  analysisModel: string | null;
  draftingModel: string | null;
  temperature: number;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

/**
 * Returns true when an org's AiSetting row represents an explicit routing
 * override rather than an untouched legacy auto-provisioned default row.
 */
export function hasExplicitOrgAiRouting(
  setting: OrgAiRoutingRecord | null | undefined,
): setting is OrgAiRoutingRecord {
  if (!setting) return false;
  const createdMs = setting.createdAt ? new Date(setting.createdAt).getTime() : null;
  const updatedMs = setting.updatedAt ? new Date(setting.updatedAt).getTime() : null;
  const untouchedDefault =
    createdMs !== null &&
    updatedMs !== null &&
    createdMs === updatedMs &&
    setting.provider === "openai" &&
    setting.model === "gpt-4o" &&
    !setting.analysisModel &&
    !setting.draftingModel &&
    setting.temperature === 0.7;

  return !untouchedDefault;
}

export type AiTaskKind = "default" | "analysis" | "drafting";

export interface ResolvedPlatformAiConfig {
  provider: AiProvider;
  model: string;
  temperature: number;
  usedOrgRouting: boolean;
}

/**
 * Resolves the effective AI provider and model for an organization using
 * exclusively platform environment keys (never per-org API keys).
 */
export function resolvePlatformAiConfig(options: {
  orgRouting?: OrgAiRoutingRecord | null;
  task?: AiTaskKind;
  preferredModel?: string | null;
  env?: NodeJS.ProcessEnv;
}): ResolvedPlatformAiConfig | null {
  const env = options.env ?? process.env;
  const task = options.task ?? "default";
  const orgRouting = options.orgRouting;

  if (
    hasExplicitOrgAiRouting(orgRouting) &&
    isValidAiProvider(orgRouting.provider) &&
    hasPlatformCredentialsForProvider(orgRouting.provider, env)
  ) {
    const taskModel =
      task === "analysis"
        ? orgRouting.analysisModel
        : task === "drafting"
          ? orgRouting.draftingModel
          : null;
    const model =
      options.preferredModel?.trim() ||
      taskModel?.trim() ||
      orgRouting.model?.trim() ||
      defaultModelForProvider(orgRouting.provider);

    return {
      provider: orgRouting.provider,
      model,
      temperature: orgRouting.temperature ?? 0.7,
      usedOrgRouting: true,
    };
  }

  const defaultProvider = getPlatformDefaultProvider(env);
  if (hasPlatformCredentialsForProvider(defaultProvider, env)) {
    return {
      provider: defaultProvider,
      model:
        options.preferredModel?.trim() ||
        getPlatformDefaultModel(defaultProvider, env),
      temperature: orgRouting?.temperature ?? 0.7,
      usedOrgRouting: false,
    };
  }

  if (!env.AI_PROVIDER?.trim()) {
    const fallbackOrder: AiProvider[] = [
      "openai",
      "openrouter",
      "anthropic",
      "bedrock",
    ];
    for (const candidate of fallbackOrder) {
      if (hasPlatformCredentialsForProvider(candidate, env)) {
        return {
          provider: candidate,
          model:
            options.preferredModel?.trim() ||
            defaultModelForProvider(candidate),
          temperature: orgRouting?.temperature ?? 0.7,
          usedOrgRouting: false,
        };
      }
    }
  }

  return null;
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

export function createAiProvider(
  provider: AiProvider,
  apiKey: string,
  model?: string,
  options?: {
    awsSecretAccessKey?: string;
    awsRegion?: string;
  },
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
      return new BedrockProvider(apiKey, model, {
        accessKeyId: apiKey,
        secretAccessKey: options?.awsSecretAccessKey,
        region: options?.awsRegion,
      });
    default:
      throw new Error(`Unknown AI provider: ${provider}`);
  }
}

export function getProviderFromEnv(): IAiProvider {
  const provider = getPlatformDefaultProvider();
  const apiKey = resolveEnvApiKey(provider);
  const model = getPlatformDefaultModel(provider);

  return createAiProvider(provider, apiKey, model);
}
