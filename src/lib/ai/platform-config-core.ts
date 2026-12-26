import {
  decryptSecret,
  isDedicatedEncryptionKeyConfigured,
} from "../security/secret-crypto.ts";
import type { AiProvider } from "./provider.ts";

export const VALID_AI_PROVIDERS: readonly AiProvider[] = [
  "openai",
  "openrouter",
  "anthropic",
  "bedrock",
] as const;

export type CredentialSource = "database" | "env" | "none";

export interface PlatformAiConfigRow {
  defaultProvider: string | null;
  defaultModel: string | null;
  openaiApiKey: string | null;
  openrouterApiKey: string | null;
  anthropicApiKey: string | null;
  awsAccessKeyId: string | null;
  awsSecretAccessKey: string | null;
  awsRegion: string | null;
  granolaApiKey: string | null;
  updatedByEmail?: string | null;
  updatedAt?: Date | string | null;
}

export interface OrgAiSettingRow {
  provider: string;
  apiKey: string | null;
  granolaApiKey: string | null;
  model: string;
  analysisModel: string | null;
  draftingModel: string | null;
  temperature: number;
}

export interface EffectivePlatformAiConfig {
  defaultProvider: AiProvider;
  defaultProviderSource: CredentialSource;
  defaultModel: string | null;
  defaultModelSource: CredentialSource;
  openaiApiKey: string | null;
  openrouterApiKey: string | null;
  anthropicApiKey: string | null;
  awsAccessKeyId: string | null;
  awsSecretAccessKey: string | null;
  awsRegion: string;
  granolaApiKey: string | null;
  sources: {
    openai: CredentialSource;
    openrouter: CredentialSource;
    anthropic: CredentialSource;
    bedrock: CredentialSource;
    granola: CredentialSource;
  };
  hasDbKeys: {
    openai: boolean;
    openrouter: boolean;
    anthropic: boolean;
    bedrock: boolean;
    granola: boolean;
  };
  hasEnvKeys: {
    openai: boolean;
    openrouter: boolean;
    anthropic: boolean;
    bedrock: boolean;
    granola: boolean;
  };
  dedicatedEncryptionKey: boolean;
  updatedByEmail: string | null;
  updatedAt: string | null;
}

export type AiTaskKind = "default" | "analysis" | "drafting";

export interface ResolvedAiSelection {
  provider: AiProvider;
  apiKey: string;
  model: string;
  awsSecretAccessKey?: string;
  awsRegion?: string;
  source: "org_key" | "org_routing_platform_key" | "platform";
}

export function isValidAiProviderValue(value: unknown): value is AiProvider {
  return (
    typeof value === "string" &&
    (VALID_AI_PROVIDERS as readonly string[]).includes(value)
  );
}

export function defaultModelForProviderName(provider: AiProvider): string {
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

export function mergePlatformAiConfig(
  dbRow: PlatformAiConfigRow | null | undefined,
  env: Record<string, string | undefined> = process.env,
  cryptoOptions?: { secrets?: string[] },
): EffectivePlatformAiConfig {
  const dbProvider = isValidAiProviderValue(dbRow?.defaultProvider?.trim())
    ? (dbRow!.defaultProvider!.trim() as AiProvider)
    : null;
  const envProvider = isValidAiProviderValue(env.AI_PROVIDER?.trim())
    ? (env.AI_PROVIDER!.trim() as AiProvider)
    : null;

  const defaultProvider: AiProvider = dbProvider ?? envProvider ?? "openai";
  const defaultProviderSource: CredentialSource = dbProvider
    ? "database"
    : envProvider
      ? "env"
      : "none";

  const dbModel = dbRow?.defaultModel?.trim() || null;
  const envModel = env.AI_MODEL?.trim() || null;
  const defaultModel = dbModel ?? envModel ?? null;
  const defaultModelSource: CredentialSource = dbModel
    ? "database"
    : envModel
      ? "env"
      : "none";

  const dbOpenai = decryptSecret(dbRow?.openaiApiKey, cryptoOptions);
  const envOpenai = env.OPENAI_API_KEY?.trim() || null;

  const dbOpenrouter = decryptSecret(dbRow?.openrouterApiKey, cryptoOptions);
  const envOpenrouter = env.OPENROUTER_API_KEY?.trim() || null;

  const dbAnthropic = decryptSecret(dbRow?.anthropicApiKey, cryptoOptions);
  const envAnthropic = env.ANTHROPIC_API_KEY?.trim() || null;

  const dbAwsAccess = decryptSecret(dbRow?.awsAccessKeyId, cryptoOptions);
  const dbAwsSecret = decryptSecret(dbRow?.awsSecretAccessKey, cryptoOptions);
  const envAwsAccess = env.AWS_ACCESS_KEY_ID?.trim() || null;
  const envAwsSecret = env.AWS_SECRET_ACCESS_KEY?.trim() || null;

  const dbBedrockReady = Boolean(dbAwsAccess && dbAwsSecret);
  const envBedrockReady = Boolean(envAwsAccess && envAwsSecret);

  const awsAccessKeyId = dbBedrockReady
    ? dbAwsAccess
    : envBedrockReady
      ? envAwsAccess
      : (dbAwsAccess ?? envAwsAccess);
  const awsSecretAccessKey = dbBedrockReady
    ? dbAwsSecret
    : envBedrockReady
      ? envAwsSecret
      : (dbAwsSecret ?? envAwsSecret);
  const awsRegion =
    dbRow?.awsRegion?.trim() || env.AWS_REGION?.trim() || "us-east-1";

  const dbGranola = decryptSecret(dbRow?.granolaApiKey, cryptoOptions);
  const envGranola = env.GRANOLA_API_KEY?.trim() || null;

  const updatedAt = dbRow?.updatedAt
    ? typeof dbRow.updatedAt === "string"
      ? dbRow.updatedAt
      : dbRow.updatedAt.toISOString()
    : null;

  return {
    defaultProvider,
    defaultProviderSource,
    defaultModel,
    defaultModelSource,
    openaiApiKey: dbOpenai ?? envOpenai,
    openrouterApiKey: dbOpenrouter ?? envOpenrouter,
    anthropicApiKey: dbAnthropic ?? envAnthropic,
    awsAccessKeyId,
    awsSecretAccessKey,
    awsRegion,
    granolaApiKey: dbGranola ?? envGranola,
    sources: {
      openai: dbOpenai ? "database" : envOpenai ? "env" : "none",
      openrouter: dbOpenrouter ? "database" : envOpenrouter ? "env" : "none",
      anthropic: dbAnthropic ? "database" : envAnthropic ? "env" : "none",
      bedrock: dbBedrockReady ? "database" : envBedrockReady ? "env" : "none",
      granola: dbGranola ? "database" : envGranola ? "env" : "none",
    },
    hasDbKeys: {
      openai: Boolean(dbOpenai),
      openrouter: Boolean(dbOpenrouter),
      anthropic: Boolean(dbAnthropic),
      bedrock: dbBedrockReady || Boolean(dbAwsAccess || dbAwsSecret),
      granola: Boolean(dbGranola),
    },
    hasEnvKeys: {
      openai: Boolean(envOpenai),
      openrouter: Boolean(envOpenrouter),
      anthropic: Boolean(envAnthropic),
      bedrock: envBedrockReady,
      granola: Boolean(envGranola),
    },
    dedicatedEncryptionKey: isDedicatedEncryptionKeyConfigured(env),
    updatedByEmail: dbRow?.updatedByEmail ?? null,
    updatedAt,
  };
}

export function getPlatformCredentialsForProvider(
  config: EffectivePlatformAiConfig,
  provider: AiProvider,
): {
  apiKey: string;
  awsSecretAccessKey?: string;
  awsRegion?: string;
} | null {
  switch (provider) {
    case "openrouter":
      return config.openrouterApiKey
        ? { apiKey: config.openrouterApiKey }
        : null;
    case "anthropic":
      return config.anthropicApiKey
        ? { apiKey: config.anthropicApiKey }
        : null;
    case "bedrock":
      return config.awsAccessKeyId && config.awsSecretAccessKey
        ? {
            apiKey: config.awsAccessKeyId,
            awsSecretAccessKey: config.awsSecretAccessKey,
            awsRegion: config.awsRegion,
          }
        : null;
    case "openai":
    default:
      return config.openaiApiKey ? { apiKey: config.openaiApiKey } : null;
  }
}

export function hasPlatformCredentialsForProvider(
  config: EffectivePlatformAiConfig,
  provider: AiProvider,
): boolean {
  return getPlatformCredentialsForProvider(config, provider) !== null;
}

export function hasAnyPlatformAiCredentials(
  config: EffectivePlatformAiConfig,
): boolean {
  if (hasPlatformCredentialsForProvider(config, config.defaultProvider)) {
    return true;
  }
  return Boolean(
    config.openaiApiKey ||
      config.openrouterApiKey ||
      config.anthropicApiKey ||
      (config.awsAccessKeyId && config.awsSecretAccessKey),
  );
}

/**
 * Resolves the effective provider, model, and credentials for an organization:
 * 1. Org custom API key + org provider/model.
 * 2. Org custom provider/model routing paired with the matching platform key.
 * 3. Platform default provider, model, and credentials (DB config -> env fallback).
 */
export function resolveEffectiveAiSelection(params: {
  orgSetting: OrgAiSettingRow | null | undefined;
  platformConfig: EffectivePlatformAiConfig;
  task?: AiTaskKind;
  preferredModel?: string | null;
  cryptoOptions?: { secrets?: string[] };
}): ResolvedAiSelection | null {
  const {
    orgSetting,
    platformConfig,
    task = "default",
    preferredModel,
    cryptoOptions,
  } = params;

  const pickOrgModel = (setting: OrgAiSettingRow, provider: AiProvider): string => {
    const trimmedPreferred = preferredModel?.trim();
    if (trimmedPreferred) return trimmedPreferred;
    if (task === "analysis" && setting.analysisModel?.trim()) {
      return setting.analysisModel.trim();
    }
    if (task === "drafting" && setting.draftingModel?.trim()) {
      return setting.draftingModel.trim();
    }
    if (setting.model?.trim()) {
      return setting.model.trim();
    }
    return defaultModelForProviderName(provider);
  };

  if (orgSetting && isValidAiProviderValue(orgSetting.provider)) {
    const orgProvider = orgSetting.provider;
    const decryptedOrgKey = decryptSecret(orgSetting.apiKey, cryptoOptions);

    if (decryptedOrgKey) {
      return {
        provider: orgProvider,
        apiKey: decryptedOrgKey,
        model: pickOrgModel(orgSetting, orgProvider),
        awsSecretAccessKey:
          orgProvider === "bedrock"
            ? (platformConfig.awsSecretAccessKey ?? undefined)
            : undefined,
        awsRegion:
          orgProvider === "bedrock" ? platformConfig.awsRegion : undefined,
        source: "org_key",
      };
    }

    const platformCredsForOrgProvider = getPlatformCredentialsForProvider(
      platformConfig,
      orgProvider,
    );
    if (platformCredsForOrgProvider) {
      return {
        provider: orgProvider,
        apiKey: platformCredsForOrgProvider.apiKey,
        model: pickOrgModel(orgSetting, orgProvider),
        awsSecretAccessKey: platformCredsForOrgProvider.awsSecretAccessKey,
        awsRegion: platformCredsForOrgProvider.awsRegion,
        source: "org_routing_platform_key",
      };
    }
  }

  const platformProvider = platformConfig.defaultProvider;
  const platformCreds = getPlatformCredentialsForProvider(
    platformConfig,
    platformProvider,
  );
  if (platformCreds) {
    return {
      provider: platformProvider,
      apiKey: platformCreds.apiKey,
      model:
        preferredModel?.trim() ||
        platformConfig.defaultModel ||
        defaultModelForProviderName(platformProvider),
      awsSecretAccessKey: platformCreds.awsSecretAccessKey,
      awsRegion: platformCreds.awsRegion,
      source: "platform",
    };
  }

  return null;
}
