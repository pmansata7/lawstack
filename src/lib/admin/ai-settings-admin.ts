import "server-only";

import { prisma } from "@/lib/prisma";
import {
  defaultModelForProvider,
  getPlatformDefaultModel,
  getPlatformDefaultProvider,
  hasExplicitOrgAiRouting,
  hasPlatformCredentialsForProvider,
  isValidAiProvider,
  type AiProvider,
} from "@/lib/ai/provider-config";
import {
  getEffectivePlatformEnvDetails,
  PLATFORM_AI_CONFIG_ID,
  seedPlatformAiConfigCache,
} from "@/lib/ai/platform-config";
import { hasCartesiaVoiceCredentials } from "@/lib/voice/platform-voice-config";
import type {
  MergedPlatformEnvResult,
  PlatformProviderCredentialStatus,
} from "@/lib/ai/platform-config-core";
import { encryptSecret } from "@/lib/security/secret-crypto";

export { isValidAiProvider };

export interface PlatformEnvStatus {
  defaultProvider: AiProvider;
  defaultModel: string | null;
  awsRegion: string;
  dedicatedEncryptionKey: boolean;
  updatedByEmail: string | null;
  updatedAt: string | null;
  providers: {
    openai: boolean;
    openrouter: boolean;
    cartesia: boolean;
    anthropic: boolean;
    bedrock: boolean;
    resend: boolean;
    twilio: boolean;
  };
  aiKeyStatus: {
    openai: PlatformProviderCredentialStatus;
    openrouter: PlatformProviderCredentialStatus;
    cartesia: PlatformProviderCredentialStatus;
    anthropic: PlatformProviderCredentialStatus;
    bedrock: PlatformProviderCredentialStatus;
    resend: PlatformProviderCredentialStatus;
    twilio: PlatformProviderCredentialStatus;
    supabaseAuthHook: PlatformProviderCredentialStatus;
  };
  voice: MergedPlatformEnvResult["voice"];
  email: MergedPlatformEnvResult["email"];
  twilio: MergedPlatformEnvResult["twilio"];
}

export interface UpdatePlatformAiConfigInput {
  defaultProvider?: string | null;
  defaultModel?: string | null;
  clearDefaultModel?: boolean;
  openaiSecret?: string;
  clearOpenaiSecret?: boolean;
  openrouterSecret?: string;
  clearOpenrouterSecret?: boolean;
  cartesiaSecret?: string;
  clearCartesiaSecret?: boolean;
  anthropicSecret?: string;
  clearAnthropicSecret?: boolean;
  awsAccessKeyId?: string;
  awsSecretAccessKey?: string;
  awsRegion?: string | null;
  clearBedrockCredentials?: boolean;
  intakeVoiceProvider?: string | null;
  intakeCartesiaModel?: string | null;
  intakeCartesiaSttModel?: string | null;
  intakeCartesiaVoiceId?: string | null;
  intakeCartesiaApiVersion?: string | null;
  intakeOpenAiTtsModel?: string | null;
  intakeOpenAiTtsVoice?: string | null;
  resendSecret?: string;
  clearResendSecret?: boolean;
  emailFrom?: string | null;
  emailReplyTo?: string | null;
  supabaseAuthHookSecret?: string;
  clearSupabaseAuthHookSecret?: boolean;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  clearTwilioCredentials?: boolean;
  twilioPhoneNumber?: string | null;
  twilioWebhookBaseUrl?: string | null;
}

export interface SanitizedOrgAiSetting {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  memberCount: number;
  hasCustomRouting: boolean;
  provider: AiProvider;
  model: string;
  analysisModel: string;
  draftingModel: string;
  temperature: number;
  updatedAt: string | null;
}

export interface UpdateOrgAiSettingInput {
  organizationId: string;
  provider?: string;
  model?: string;
  analysisModel?: string | null;
  draftingModel?: string | null;
  temperature?: number;
  resetToPlatformDefault?: boolean;
}

function buildPlatformEnvStatusFromDetails(
  details: MergedPlatformEnvResult,
): PlatformEnvStatus {
  const effectiveEnv = details.env;

  return {
    defaultProvider: getPlatformDefaultProvider(effectiveEnv),
    defaultModel: effectiveEnv.AI_MODEL?.trim() || null,
    awsRegion: details.awsRegion,
    dedicatedEncryptionKey: details.dedicatedEncryptionKey,
    updatedByEmail: details.updatedByEmail,
    updatedAt: details.updatedAt,
    providers: {
      openai: hasPlatformCredentialsForProvider("openai", effectiveEnv),
      openrouter: hasPlatformCredentialsForProvider("openrouter", effectiveEnv),
      cartesia: hasCartesiaVoiceCredentials(effectiveEnv),
      anthropic: hasPlatformCredentialsForProvider("anthropic", effectiveEnv),
      bedrock: hasPlatformCredentialsForProvider("bedrock", effectiveEnv),
      resend: details.email.resend.configured,
      twilio: details.twilio.credentials.configured,
    },
    aiKeyStatus: {
      openai: {
        configured: details.sources.openai !== "none",
        source: details.sources.openai,
        hasDbKey: details.hasDbKeys.openai,
        hasEnvKey: details.hasEnvKeys.openai,
      },
      openrouter: {
        configured: details.sources.openrouter !== "none",
        source: details.sources.openrouter,
        hasDbKey: details.hasDbKeys.openrouter,
        hasEnvKey: details.hasEnvKeys.openrouter,
      },
      cartesia: {
        configured: details.sources.cartesia !== "none",
        source: details.sources.cartesia,
        hasDbKey: details.hasDbKeys.cartesia,
        hasEnvKey: details.hasEnvKeys.cartesia,
      },
      anthropic: {
        configured: details.sources.anthropic !== "none",
        source: details.sources.anthropic,
        hasDbKey: details.hasDbKeys.anthropic,
        hasEnvKey: details.hasEnvKeys.anthropic,
      },
      bedrock: {
        configured: details.sources.bedrock !== "none",
        source: details.sources.bedrock,
        hasDbKey: details.hasDbKeys.bedrock,
        hasEnvKey: details.hasEnvKeys.bedrock,
      },
      resend: details.email.resend,
      twilio: details.twilio.credentials,
      supabaseAuthHook: details.email.supabaseAuthHook,
    },
    voice: details.voice,
    email: details.email,
    twilio: details.twilio,
  };
}

function trimOrNull(value: string | null | undefined): string | null {
  if (value === null) return null;
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed || null;
}

function optionalPlainStringUpdate(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  return trimOrNull(value);
}

export async function getPlatformEnvStatus(): Promise<PlatformEnvStatus> {
  const details = await getEffectivePlatformEnvDetails();
  return buildPlatformEnvStatusFromDetails(details);
}

function resolveEncryptedUpdate(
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
): Promise<PlatformEnvStatus> {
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

  const openaiUpdate = resolveEncryptedUpdate(
    input.openaiSecret,
    input.clearOpenaiSecret,
  );
  const openrouterUpdate = resolveEncryptedUpdate(
    input.openrouterSecret,
    input.clearOpenrouterSecret,
  );
  const cartesiaUpdate = resolveEncryptedUpdate(
    input.cartesiaSecret,
    input.clearCartesiaSecret,
  );
  const anthropicUpdate = resolveEncryptedUpdate(
    input.anthropicSecret,
    input.clearAnthropicSecret,
  );
  const awsAccessKeyIdUpdate = resolveEncryptedUpdate(
    input.awsAccessKeyId,
    input.clearBedrockCredentials,
  );
  const awsSecretAccessKeyUpdate = resolveEncryptedUpdate(
    input.awsSecretAccessKey,
    input.clearBedrockCredentials,
  );

  const resendUpdate = resolveEncryptedUpdate(
    input.resendSecret,
    input.clearResendSecret,
  );
  const supabaseAuthHookUpdate = resolveEncryptedUpdate(
    input.supabaseAuthHookSecret,
    input.clearSupabaseAuthHookSecret,
  );
  const twilioAccountSidUpdate = resolveEncryptedUpdate(
    input.twilioAccountSid,
    input.clearTwilioCredentials,
  );
  const twilioAuthTokenUpdate = resolveEncryptedUpdate(
    input.twilioAuthToken,
    input.clearTwilioCredentials,
  );

  const upserted = await prisma.platformAiConfig.upsert({
    where: { id: PLATFORM_AI_CONFIG_ID },
    create: {
      id: PLATFORM_AI_CONFIG_ID,
      defaultProvider: defaultProviderUpdate ?? null,
      defaultModel: defaultModelUpdate ?? null,
      openaiApiKey: openaiUpdate ?? null,
      openrouterApiKey: openrouterUpdate ?? null,
      cartesiaApiKey: cartesiaUpdate ?? null,
      anthropicApiKey: anthropicUpdate ?? null,
      awsAccessKeyId: awsAccessKeyIdUpdate ?? null,
      awsSecretAccessKey: awsSecretAccessKeyUpdate ?? null,
      awsRegion: awsRegionUpdate ?? null,
      intakeVoiceProvider: optionalPlainStringUpdate(
        input.intakeVoiceProvider,
      ),
      intakeCartesiaModel: optionalPlainStringUpdate(input.intakeCartesiaModel),
      intakeCartesiaSttModel: optionalPlainStringUpdate(
        input.intakeCartesiaSttModel,
      ),
      intakeCartesiaVoiceId: optionalPlainStringUpdate(
        input.intakeCartesiaVoiceId,
      ),
      intakeCartesiaApiVersion: optionalPlainStringUpdate(
        input.intakeCartesiaApiVersion,
      ),
      intakeOpenAiTtsModel: optionalPlainStringUpdate(input.intakeOpenAiTtsModel),
      intakeOpenAiTtsVoice: optionalPlainStringUpdate(input.intakeOpenAiTtsVoice),
      resendApiKey: resendUpdate ?? null,
      emailFrom: optionalPlainStringUpdate(input.emailFrom),
      emailReplyTo: optionalPlainStringUpdate(input.emailReplyTo),
      supabaseAuthHookSecret: supabaseAuthHookUpdate ?? null,
      twilioAccountSid: twilioAccountSidUpdate ?? null,
      twilioAuthToken: twilioAuthTokenUpdate ?? null,
      twilioPhoneNumber: optionalPlainStringUpdate(input.twilioPhoneNumber),
      twilioWebhookBaseUrl: optionalPlainStringUpdate(input.twilioWebhookBaseUrl),
      updatedByEmail,
    },
    update: {
      defaultProvider: defaultProviderUpdate,
      defaultModel: defaultModelUpdate,
      openaiApiKey: openaiUpdate,
      openrouterApiKey: openrouterUpdate,
      cartesiaApiKey: cartesiaUpdate,
      anthropicApiKey: anthropicUpdate,
      awsAccessKeyId: awsAccessKeyIdUpdate,
      awsSecretAccessKey: awsSecretAccessKeyUpdate,
      awsRegion: awsRegionUpdate,
      intakeVoiceProvider: optionalPlainStringUpdate(input.intakeVoiceProvider),
      intakeCartesiaModel: optionalPlainStringUpdate(input.intakeCartesiaModel),
      intakeCartesiaSttModel: optionalPlainStringUpdate(
        input.intakeCartesiaSttModel,
      ),
      intakeCartesiaVoiceId: optionalPlainStringUpdate(
        input.intakeCartesiaVoiceId,
      ),
      intakeCartesiaApiVersion: optionalPlainStringUpdate(
        input.intakeCartesiaApiVersion,
      ),
      intakeOpenAiTtsModel: optionalPlainStringUpdate(input.intakeOpenAiTtsModel),
      intakeOpenAiTtsVoice: optionalPlainStringUpdate(input.intakeOpenAiTtsVoice),
      resendApiKey: resendUpdate,
      emailFrom: optionalPlainStringUpdate(input.emailFrom),
      emailReplyTo: optionalPlainStringUpdate(input.emailReplyTo),
      supabaseAuthHookSecret: supabaseAuthHookUpdate,
      twilioAccountSid: twilioAccountSidUpdate,
      twilioAuthToken: twilioAuthTokenUpdate,
      twilioPhoneNumber: optionalPlainStringUpdate(input.twilioPhoneNumber),
      twilioWebhookBaseUrl: optionalPlainStringUpdate(input.twilioWebhookBaseUrl),
      updatedByEmail,
    },
  });

  const details = seedPlatformAiConfigCache(upserted);
  return buildPlatformEnvStatusFromDetails(details);
}

export async function listOrganizationAiSettingsForSuperAdmin(): Promise<
  SanitizedOrgAiSetting[]
> {
  const [organizations, aiSettings, platformDetails] = await Promise.all([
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
        createdAt: true,
        updatedAt: true,
      },
    }),
    getEffectivePlatformEnvDetails(),
  ]);

  const byOrgId = new Map(aiSettings.map((row) => [row.organizationId, row]));
  const platformProvider = getPlatformDefaultProvider(platformDetails.env);
  const platformModel = getPlatformDefaultModel(
    platformProvider,
    platformDetails.env,
  );

  return organizations.map((org) => {
    const setting = byOrgId.get(org.id);
    const hasCustomRouting = hasExplicitOrgAiRouting(setting);
    const provider: AiProvider =
      hasCustomRouting && isValidAiProvider(setting.provider)
        ? setting.provider
        : platformProvider;

    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      hasCustomRouting,
      provider,
      model: hasCustomRouting
        ? setting.model || defaultModelForProvider(provider)
        : platformModel,
      analysisModel: hasCustomRouting ? (setting.analysisModel ?? "") : "",
      draftingModel: hasCustomRouting ? (setting.draftingModel ?? "") : "",
      temperature: hasCustomRouting ? setting.temperature : 0.7,
      updatedAt:
        hasCustomRouting && setting.updatedAt
          ? setting.updatedAt.toISOString()
          : null,
    };
  });
}

export async function updateOrganizationAiSettingForSuperAdmin(
  input: UpdateOrgAiSettingInput,
): Promise<SanitizedOrgAiSetting | null> {
  const [org, platformDetails] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: input.organizationId },
      select: {
        id: true,
        name: true,
        type: true,
        _count: { select: { members: true } },
      },
    }),
    getEffectivePlatformEnvDetails(),
  ]);

  if (!org) {
    return null;
  }

  const platformProvider = getPlatformDefaultProvider(platformDetails.env);

  if (input.resetToPlatformDefault) {
    await prisma.aiSetting.deleteMany({
      where: { organizationId: org.id },
    });

    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      hasCustomRouting: false,
      provider: platformProvider,
      model: getPlatformDefaultModel(platformProvider, platformDetails.env),
      analysisModel: "",
      draftingModel: "",
      temperature: 0.7,
      updatedAt: null,
    };
  }

  const provider: AiProvider = isValidAiProvider(input.provider)
    ? input.provider
    : platformProvider;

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

  const now = new Date();
  const createdBeforeNow = new Date(now.getTime() - 1000);

  const updated = await prisma.aiSetting.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      provider,
      model: trimmedModel,
      analysisModel: trimmedAnalysisModel,
      draftingModel: trimmedDraftingModel,
      temperature: normalizedTemp,
      createdAt: createdBeforeNow,
      updatedAt: now,
    },
    update: {
      provider: isValidAiProvider(input.provider) ? input.provider : undefined,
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
      updatedAt: now,
    },
    select: {
      organizationId: true,
      provider: true,
      model: true,
      analysisModel: true,
      draftingModel: true,
      temperature: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const resolvedProvider: AiProvider = isValidAiProvider(updated.provider)
    ? updated.provider
    : platformProvider;

  return {
    organizationId: org.id,
    organizationName: org.name,
    organizationType: org.type,
    memberCount: org._count.members,
    hasCustomRouting: hasExplicitOrgAiRouting(updated),
    provider: resolvedProvider,
    model: updated.model,
    analysisModel: updated.analysisModel ?? "",
    draftingModel: updated.draftingModel ?? "",
    temperature: updated.temperature,
    updatedAt: updated.updatedAt.toISOString(),
  };
}
