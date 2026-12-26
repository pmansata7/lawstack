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
} from "@/lib/ai/provider";

export { isValidAiProvider };

export interface PlatformEnvStatus {
  defaultProvider: AiProvider;
  defaultModel: string | null;
  providers: {
    openai: boolean;
    openrouter: boolean;
    anthropic: boolean;
    bedrock: boolean;
    resend: boolean;
    twilio: boolean;
  };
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

export function getPlatformEnvStatus(): PlatformEnvStatus {
  return {
    defaultProvider: getPlatformDefaultProvider(),
    defaultModel: process.env.AI_MODEL?.trim() || null,
    providers: {
      openai: hasPlatformCredentialsForProvider("openai"),
      openrouter: hasPlatformCredentialsForProvider("openrouter"),
      anthropic: hasPlatformCredentialsForProvider("anthropic"),
      bedrock: hasPlatformCredentialsForProvider("bedrock"),
      resend: Boolean(process.env.RESEND_API_KEY?.trim()),
      twilio: Boolean(
        process.env.TWILIO_ACCOUNT_SID?.trim() &&
          process.env.TWILIO_AUTH_TOKEN?.trim(),
      ),
    },
  };
}

export async function listOrganizationAiSettingsForSuperAdmin(): Promise<
  SanitizedOrgAiSetting[]
> {
  const [organizations, aiSettings] = await Promise.all([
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
  ]);

  const byOrgId = new Map(aiSettings.map((row) => [row.organizationId, row]));
  const platformProvider = getPlatformDefaultProvider();
  const platformModel = getPlatformDefaultModel(platformProvider);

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
  const org = await prisma.organization.findUnique({
    where: { id: input.organizationId },
    select: {
      id: true,
      name: true,
      type: true,
      _count: { select: { members: true } },
    },
  });

  if (!org) {
    return null;
  }

  if (input.resetToPlatformDefault) {
    await prisma.aiSetting.deleteMany({
      where: { organizationId: org.id },
    });

    const platformProvider = getPlatformDefaultProvider();
    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      hasCustomRouting: false,
      provider: platformProvider,
      model: getPlatformDefaultModel(platformProvider),
      analysisModel: "",
      draftingModel: "",
      temperature: 0.7,
      updatedAt: null,
    };
  }

  const provider: AiProvider = isValidAiProvider(input.provider)
    ? input.provider
    : getPlatformDefaultProvider();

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
    : getPlatformDefaultProvider();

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
