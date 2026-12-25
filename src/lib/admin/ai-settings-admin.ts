import "server-only";

import { prisma } from "@/lib/prisma";
import {
  defaultModelForProvider,
  type AiProvider,
} from "@/lib/ai/provider";

const VALID_PROVIDERS = new Set<AiProvider>([
  "openai",
  "openrouter",
  "anthropic",
  "bedrock",
]);

export interface PlatformEnvStatus {
  defaultProvider: string;
  defaultModel: string | null;
  providers: {
    openai: boolean;
    openrouter: boolean;
    anthropic: boolean;
    bedrock: boolean;
    granola: boolean;
  };
}

export interface SanitizedOrgAiSetting {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  memberCount: number;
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
}

export function isValidAiProvider(value: unknown): value is AiProvider {
  return typeof value === "string" && VALID_PROVIDERS.has(value as AiProvider);
}

export function getPlatformEnvStatus(): PlatformEnvStatus {
  return {
    defaultProvider: process.env.AI_PROVIDER?.trim() || "openai",
    defaultModel: process.env.AI_MODEL?.trim() || null,
    providers: {
      openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
      openrouter: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      bedrock: Boolean(
        process.env.AWS_ACCESS_KEY_ID?.trim() &&
          process.env.AWS_SECRET_ACCESS_KEY?.trim(),
      ),
      granola: Boolean(process.env.GRANOLA_API_KEY?.trim()),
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
        apiKey: true,
        granolaApiKey: true,
        updatedAt: true,
      },
    }),
  ]);

  const byOrgId = new Map(aiSettings.map((row) => [row.organizationId, row]));

  return organizations.map((org) => {
    const setting = byOrgId.get(org.id);
    const provider = setting?.provider ?? "openai";
    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationType: org.type,
      memberCount: org._count.members,
      provider,
      model: setting?.model ?? defaultModelForProvider(provider as AiProvider),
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

  const provider: AiProvider = isValidAiProvider(input.provider)
    ? input.provider
    : "openai";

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

  const trimmedApiKey =
    typeof input.apiKey === "string" && input.apiKey.trim()
      ? input.apiKey.trim()
      : undefined;

  const trimmedGranolaApiKey =
    typeof input.granolaApiKey === "string" && input.granolaApiKey.trim()
      ? input.granolaApiKey.trim()
      : undefined;

  const apiKeyUpdate = input.clearApiKey
    ? null
    : trimmedApiKey !== undefined
      ? trimmedApiKey
      : undefined;

  const granolaApiKeyUpdate = input.clearGranolaApiKey
    ? null
    : trimmedGranolaApiKey !== undefined
      ? trimmedGranolaApiKey
      : undefined;

  const updated = await prisma.aiSetting.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      provider,
      apiKey: input.clearApiKey ? null : (trimmedApiKey ?? null),
      granolaApiKey: input.clearGranolaApiKey
        ? null
        : (trimmedGranolaApiKey ?? null),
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
