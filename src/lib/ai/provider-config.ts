// ─── Pure AI Provider Config & Routing Helpers (Zero SDK Imports) ─────
// Safe to import in non-AI routes (org-metrics, onboarding, settings, admin)
// without bundling or cold-loading OpenAI, Anthropic, or AWS Bedrock SDKs.

export type AiProvider = "openai" | "openrouter" | "anthropic" | "bedrock";

/** Platform default when `AI_PROVIDER` / Super Admin default is unset. */
export const PLATFORM_PRIMARY_AI_PROVIDER: AiProvider = "openrouter";

/** Credential scan order when the configured provider has no key. */
export const PLATFORM_PROVIDER_FALLBACK_ORDER: readonly AiProvider[] = [
  "openrouter",
  "openai",
  "anthropic",
  "bedrock",
] as const;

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

const OPENROUTER_REASONING_MODEL_RE =
  /claude-(?:opus|sonnet|haiku|fable|mythos)-5|glm-5|\b(?:o1|o3|o4|gpt-5|gpt-6)\b|deepseek[-/]?r1|reasoner|thinking|qwq|qwen3|gemini-2\.5|gemini-3/i;

export function modelDisallowsCustomTemperature(model: string): boolean {
  return NO_CUSTOM_TEMPERATURE_MODEL_RE.test(model);
}

export function isClaude5ThinkingModel(model: string): boolean {
  return CLAUDE_5_THINKING_MODEL_RE.test(model);
}

export function isOpenRouterReasoningModel(model: string): boolean {
  return OPENROUTER_REASONING_MODEL_RE.test(model);
}

export function buildOpenAIChatParams(
  providerName: AiProvider,
  model: string,
  messages: ChatMessage[],
  options?: CompletionOptions,
): Record<string, unknown> {
  const disallowTemp = modelDisallowsCustomTemperature(model);
  const isClaude5 = isClaude5ThinkingModel(model);
  const isOpenRouterReasoning =
    providerName === "openrouter" && isOpenRouterReasoningModel(model);
  const params: Record<string, unknown> = {
    model,
    messages,
  };

  if (!disallowTemp) {
    params.temperature = options?.temperature ?? 0.7;
  }

  if (options?.maxTokens !== undefined) {
    // Adaptive-thinking / reasoning models share max_tokens with the visible reply,
    // so small budgets (e.g. 2048) can exhaust tokens before emitting JSON.
    const effectiveMaxTokens =
      isClaude5 || isOpenRouterReasoning
        ? Math.max(options.maxTokens, 8192)
        : options.maxTokens;
    if (providerName === "openai" && disallowTemp) {
      params.max_completion_tokens = effectiveMaxTokens;
    } else {
      params.max_tokens = effectiveMaxTokens;
    }
  }

  if (
    isOpenRouterReasoning &&
    options?.temperature !== undefined &&
    options.temperature <= 0.3
  ) {
    // Keep structured JSON extraction turns fast and prevent thinking exhaustion.
    params.reasoning = { effort: "low" };
  }

  return params;
}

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
  return PLATFORM_PRIMARY_AI_PROVIDER;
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
  return PLATFORM_PROVIDER_FALLBACK_ORDER.some((candidate) =>
    hasPlatformCredentialsForProvider(candidate, env),
  );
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
  const createdMs = setting.createdAt
    ? new Date(setting.createdAt).getTime()
    : null;
  const updatedMs = setting.updatedAt
    ? new Date(setting.updatedAt).getTime()
    : null;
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

  const explicitProvider = Boolean(env.AI_PROVIDER?.trim());
  const envModel = env.AI_MODEL?.trim() || null;
  for (const candidate of PLATFORM_PROVIDER_FALLBACK_ORDER) {
    if (hasPlatformCredentialsForProvider(candidate, env)) {
      return {
        provider: candidate,
        model:
          options.preferredModel?.trim() ||
          (!explicitProvider && envModel
            ? envModel
            : defaultModelForProvider(candidate)),
        temperature: orgRouting?.temperature ?? 0.7,
        usedOrgRouting: false,
      };
    }
  }

  return null;
}
