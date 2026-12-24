import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  type AiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";

export const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "This firm's intake is not available yet.";

export class ClientIntakeAiNotConfiguredError extends Error {
  constructor() {
    super(CLIENT_INTAKE_UNAVAILABLE_MESSAGE);
    this.name = "ClientIntakeAiNotConfiguredError";
  }
}

export async function isClientIntakeAiConfigured(
  organizationId: string,
): Promise<boolean> {
  const aiSetting = await prisma.aiSetting.findUnique({
    where: { organizationId },
    select: { apiKey: true, provider: true },
  });
  return Boolean(aiSetting?.apiKey && aiSetting.provider);
}

export async function isOrgOpenAiTtsConfigured(
  organizationId: string,
): Promise<boolean> {
  const aiSetting = await prisma.aiSetting.findUnique({
    where: { organizationId },
    select: { apiKey: true, provider: true },
  });
  return aiSetting?.provider === "openai" && Boolean(aiSetting.apiKey);
}

/**
 * Client-facing intake only: uses the organization's AiSetting row — never platform env keys.
 */
export async function resolveClientIntakeAiProvider(
  organizationId: string,
  preferredModel?: string | null,
): Promise<IAiProvider> {
  const aiSetting = await prisma.aiSetting.findUnique({
    where: { organizationId },
  });

  if (aiSetting?.apiKey && aiSetting.provider) {
    const model =
      preferredModel ??
      aiSetting.draftingModel ??
      aiSetting.model ??
      undefined;
    return createAiProvider(
      aiSetting.provider as AiProvider,
      aiSetting.apiKey,
      model,
    );
  }

  throw new ClientIntakeAiNotConfiguredError();
}