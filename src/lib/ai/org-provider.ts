import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  getProviderFromEnv,
  resolveEnvProviderConfig,
  type AiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "AI is not configured for this workspace. Please contact your Lawstack administrator.",
    );
    this.name = "AiNotConfiguredError";
  }
}

function hasEnvAiCredentials(): boolean {
  return resolveEnvProviderConfig() !== null;
}

export async function getAiProviderForOrganization(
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

  if (!hasEnvAiCredentials()) {
    throw new AiNotConfiguredError();
  }

  return getProviderFromEnv();
}
