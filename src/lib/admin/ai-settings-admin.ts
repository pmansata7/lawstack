import "server-only";

import { prisma } from "@/lib/prisma";
import {
  defaultModelForProvider,
  type AiProvider,
} from "@/lib/ai/provider";
import {
  getEffectivePlatformAiConfig,
  PLATFORM_AI_CONFIG_ID,
} from "@/lib/ai/platform-config";
import {
  isValidAiProviderValue,
  type CredentialSource,
} from "@/lib/ai/platform-config-core";
import { encryptSecret } from "@/lib/security/secret-crypto";

export interface PlatformProviderCredentialStatus {
  configured: boolean;
  source: CredentialSource;
  hasDbKey: boolean;
  hasEnvKey: boolean;
}

export interface PlatformAiStatus {
  defaultProvider: AiProvider;
  defaultProviderSource: CredentialSource;
  defaultModel: string | null;
  defaultModelSource: CredentialSource;
  awsRegion: string;
  dedicatedEncryptionKey: boolean;
  updatedByEmail: string | null;
  updatedAt: string | null;
  providers: {
    openai: PlatformProviderCredentialStatus;
    openrouter: PlatformProviderCredentialStatus;
    anthropic: PlatformProviderCredentialStatus;
    bedrock: PlatformProviderCredentialStatus;
    granola: PlatformProviderCredentialStatus;
  };
}

export interface UpdatePlatformAiConfigInput {
  defaultProvider?: string | null;
  defaultModel?: string | null;
  clearDefaultModel?: boolean;
  openaiApiKey?: string;
  clearOpenaiApiKey?: boolean;
  openrouterApiKey?: string;
  clearOpenrouterApiKey?: boolean;
  anthropicApiKey?: string;
  clearAnthropicApiKey?: boolean;
  awsAccessKeyId?: string;
  awsSecretAccessKey?: string;
  awsRegion?: string | null;
  clearBedrockCredentials?: boolean;
  granolaApiKey?: string;
  clearGranolaApiKey?: boolean;
}

export interface SanitizedOrgAiSetting {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  memberCount: number;
  hasCustomOverride: boolean;
  provider: string;
  model: string;
  analysisModel: string;
  draftingModel: string;
  temperature: number;
  hasApiKey: boolean;
  hasGranolaApiKey: boolean;
  updatedAt: string | null;
}

export interface UpdateOrgAiSettingInput {
  organizationId: string;
  provider?: string;
  model?: string;
  analysisModel?: string | null;
  draftingModel?: string | null;
  temperature?: number;
  apiKey?: string;
  granolaApiKey?: string;
  clearApiKey?: boolean;
  clearGranolaApiKey?: boolean;
  resetToPlatformDefaults?: boolean;
}

export function isValidAiProvider(value: unknown): value is AiProvider {
  return isValidAiProviderValue(value);
}

export async function getPlatformAiStatusForSuperAdmin(): Promise<PlatformAiStatus> {
  const effective = await getEffectivePlatformAiConfig();
  return {
    defaultProvider: effective.defaultProvider,
    defaultProviderSource: effective.defaultProviderSource,
    defaultModel: effective.defaultModel,
    defaultModelSource: effective.defaultModelSource,
    awsRegion: effective.awsRegion,
    dedicatedEncryptionKey: effective.dedicatedEncryptionKey,
    updatedByEmail: effective.updatedByEmail,
    updatedAt: effective.updatedAt,
    providers: {
      openai: {
        configured: effective.sources.openai !== "none",
        source: effective.sources.openai,
        hasDbKey: effective.hasDbKeys.openai,
        hasEnvKey: effective.hasEnvKeys.openai,
      },
      openrouter: {
        configured: effective.sources.openrouter !== "none",
        source: effective.sources.openrouter,
        hasDbKey: effective.hasDbKeys.openrouter,
        hasEnvKey: effective.hasEnvKeys.openrouter,
      },
      anthropic: {
        configured: effective.sources.anthropic !== "none",
        source: effective.sources.anthropic,
        hasDbKey: effective.hasDbKeys.anthropic,
        hasEnvKey: effective.hasEnvKeys.anthropic,
      },
      bedrock: {
        configured: effective.sources.bedrock !== "none",
        source: effective.sources.bedrock,
        hasDbKey: effective.hasDbKeys.bedrock,
        hasEnvKey: effective.hasEnvKeys.bedrock,
      },
      granola: {
        configured: effective.sources.granola !== "none",
        source: effective.sources.granola,
        hasDbKey: effective.hasDbKeys.granola,
        hasEnvKey: effective.hasEnvKeys.granola,
      },
    },
  };
}

function resolveSecretUpdate(
  rawValue: string | undefined,
  clear: boolean | undefined,
): string | null | undefined {
  if (clear) return null;
  const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!trimmed) return undefined;
  return encryptSecret(trimmed);
}

export async function updatePlatformAiConfigForSuperAdmin(
  input: UpdatePlatformAiConfigInput,
  updatedByEmail: string,
): Promise<PlatformAiStatus> {
  const defaultProviderUpdate =
    input.defaultProvider === null
      ? null
      : isValidAiProvider(input.defaultProvider)
        ? input.defaultProvider
        : undefined;

  const trimmedModel =
    typeof input.defaultModel === "string" ? input.defaultModel.trim() : "";
  const defaultModelUpdate = input.clearDefaultModel
    ? null
    : input.defaultModel !== undefined
      ? trimmedModel || null
      : undefined;

  const trimmedAwsRegion =
    typeof input.awsRegion === "string" ? input.awsRegion.trim() : "";
  const awsRegionUpdate = input.clearBedrockCredentials
    ? null
    : input.awsRegion !== undefined
      ? trimmedAwsRegion || null
      : undefined;

  const openaiUpdate = resolveSecretUpdate(
    input.openaiApiKey,
    input.clearOpenaiApiKey,
  );
  const openrouterUpdate = resolveSecretUpdate(
    input.openrouterApiKey,
    input.clearOpenrouterApiKey,
  );
  const anthropicUpdate = resolveSecretUpdate(
    input.anthropicApiKey,
    input.clearAnthropicApiKey,
  );
  const awsAccessKeyIdUpdate = resolveSecretUpdate(
    input.awsAccessKeyId,
    input.clearBedrockCredentials,
  );
  const awsSecretAccessKeyUpdate = resolveSecretUpdate(
    input.awsSecretAccessKey,
    input.clearBedrockCredentials,
  );
  const granolaUpdate = resolveSecretUpdate(
    input.granolaApiKey,
    input.clearGranolaApiKey,
  );

  await prisma.platformAiConfig.upsert({
    where: { id: PLATFORM_AI_CONFIG_ID },
    create: {
      id: PLATFORM_AI_CONFIG_ID,
      defaultProvider: defaultProviderUpdate ?? null,
      defaultModel: defaultModelUpdate ?? null,
      openaiApiKey: openaiUpdate ?? null,
      openrouterApiKey: openrouterUpdate ?? null,
      anthropicApiKey: anthropicUpdate ?? null,
      awsAccessKeyId: awsAccessKeyIdUpdate ?? null,
      awsSecretAccessKey: awsSecretAccessKeyUpdate ?? null,
      awsRegion: awsRegionUpdate ?? null,
      granolaApiKey: granolaUpdate ?? null,
      updatedByEmail,
    },
    update: {
      defaultProvider: defaultProviderUpdate,
      defaultModel: defaultModelUpdate,
      openaiApiKey: openaiUpdate,
      openrouterApiKey: openrouterUpdate,
      anthropicApiKey: anthropicUpdate,
      awsAccessKeyId: awsAccessKeyIdUpdate,
      awsSecretAccessKey: awsSecretAccessKeyUpdate,
      awsRegion: awsRegionUpdate,
      granolaApiKey: granolaUpdate,
      updatedByEmail,
    },
  });

  return getPlatformAiStatusForSuperAdmin();
}

export async function listOrganizationAiSettingsForSuperAdmin(): Promise<
  SanitizedOrgAiSetting[]
> {
  const [organizations, aiSettings, platformConfig] = await Promise.all([
    prisma.organization.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        type: true,
        _count: {
          select: {
            members: true,
          },
        },
      },
    }),
    prisma.aiSetting.findMany({
      select: {
        organizationId: true,
        provider: true,
        model: true,
        analysisModel: true,
        draftingModel: true,
        temperature: true,
        apiKey: true,
        granolaApiKey: true,
        updatedAt: true,
      },
    }),
    getEffectivePlatformAiConfig(),
  ]);

  const byOrgId = new Map(aiSettings.map((row) => [row.organizationId, row]));

  return organizations.map((org) => {
    const setting = byOrgId.get(org.id);
    const provider = setting?.provider ?? platformConfig.defaultProvider;
    const defaultModel =
      platformConfig.defaultModel ??
      defaultModelForProvider(platformConfig.defaultProvider);

    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      hasCustomOverride: Boolean(setting),
      provider,
      model:
        setting?.model ??
        (provider === platformConfig.defaultProvider
          ? defaultModel
          : defaultModelForProvider(provider as AiProvider)),
      analysisModel: setting?.analysisModel ?? "",
      draftingModel: setting?.draftingModel ?? "",
      temperature: setting?.temperature ?? 0.7,
      hasApiKey: Boolean(setting?.apiKey?.trim()),
      hasGranolaApiKey: Boolean(setting?.granolaApiKey?.trim()),
      updatedAt: setting?.updatedAt ? setting.updatedAt.toISOString() : null,
    };
  });
}

export async function updateOrganizationAiSettingForSuperAdmin(
  input: UpdateOrgAiSettingInput,
): Promise<SanitizedOrgAiSetting | null> {
  const [org, platformConfig] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: input.organizationId },
      select: {
        id: true,
        name: true,
        type: true,
        _count: { select: { members: true } },
      },
    }),
    getEffectivePlatformAiConfig(),
  ]);

  if (!org) {
    return null;
  }

  if (input.resetToPlatformDefaults) {
    await prisma.aiSetting.deleteMany({
      where: { organizationId: org.id },
    });

    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      hasCustomOverride: false,
      provider: platformConfig.defaultProvider,
      model:
        platformConfig.defaultModel ??
        defaultModelForProvider(platformConfig.defaultProvider),
      analysisModel: "",
      draftingModel: "",
      temperature: 0.7,
      hasApiKey: false,
      hasGranolaApiKey: false,
      updatedAt: null,
    };
  }

  const provider: AiProvider = isValidAiProvider(input.provider)
    ? input.provider
    : platformConfig.defaultProvider;

  const trimmedModel =
    typeof input.model === "string" && input.model.trim()
      ? input.model.trim()
      : defaultModelForProvider(provider);

  const normalizedTemp =
    typeof input.temperature === "number" &&
    Number.isFinite(input.temperature) &&
    input.temperature >= 0 &&
    input.temperature <= 1
      ? input.temperature
      : 0.7;

  const trimmedAnalysisModel =
    typeof input.analysisModel === "string" && input.analysisModel.trim()
      ? input.analysisModel.trim()
      : null;

  const trimmedDraftingModel =
    typeof input.draftingModel === "string" && input.draftingModel.trim()
      ? input.draftingModel.trim()
      : null;

  const apiKeyUpdate = resolveSecretUpdate(input.apiKey, input.clearApiKey);
  const granolaApiKeyUpdate = resolveSecretUpdate(
    input.granolaApiKey,
    input.clearGranolaApiKey,
  );

  const updated = await prisma.aiSetting.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      provider,
      apiKey: apiKeyUpdate ?? null,
      granolaApiKey: granolaApiKeyUpdate ?? null,
      model: trimmedModel,
      analysisModel: trimmedAnalysisModel,
      draftingModel: trimmedDraftingModel,
      temperature: normalizedTemp,
    },
    update: {
      provider: isValidAiProvider(input.provider) ? input.provider : undefined,
      apiKey: apiKeyUpdate,
      granolaApiKey: granolaApiKeyUpdate,
      model:
        typeof input.model === "string" && input.model.trim()
          ? input.model.trim()
          : undefined,
      analysisModel:
        input.analysisModel !== undefined ? trimmedAnalysisModel : undefined,
      draftingModel:
        input.draftingModel !== undefined ? trimmedDraftingModel : undefined,
      temperature:
        typeof input.temperature === "number" &&
        Number.isFinite(input.temperature) &&
        input.temperature >= 0 &&
        input.temperature <= 1
          ? input.temperature
          : undefined,
    },
    select: {
      organizationId: true,
      provider: true,
      model: true,
      analysisModel: true,
      draftingModel: true,
      temperature: true,
      apiKey: true,
      granolaApiKey: true,
      updatedAt: true,
    },
  });

  return {
    organizationId: org.id,
    organizationName: org.name,
    organizationType: org.type,
    memberCount: org._count.members,
    hasCustomOverride: true,
    provider: updated.provider,
    model: updated.model,
    analysisModel: updated.analysisModel ?? "",
    draftingModel: updated.draftingModel ?? "",
    temperature: updated.temperature,
    hasApiKey: Boolean(updated.apiKey?.trim()),
    hasGranolaApiKey: Boolean(updated.granolaApiKey?.trim()),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
