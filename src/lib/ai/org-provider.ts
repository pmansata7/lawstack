import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  resolveEnvApiKey,
  resolvePlatformAiConfig,
  type AiTaskKind,
  type IAiProvider,
} from "@/lib/ai/provider";

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "AI is not configured on this platform deployment. Please contact your Lawstack administrator.",
    );
    this.name = "AiNotConfiguredError";
  }
}

/**
 * Resolves the AI provider for an organization using platform environment keys
 * exclusively, honoring any Super Admin per-org model routing override.
 */
export async function getAiProviderForOrganization(
  organizationId: string,
  preferredModel?: string | null,
  task: AiTaskKind = "default",
): Promise<IAiProvider> {
  const aiSetting = await prisma.aiSetting.findUnique({
    where: { organizationId },
    select: {
      provider: true,
      model: true,
      analysisModel: true,
      draftingModel: true,
      temperature: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const resolved = resolvePlatformAiConfig({
    orgRouting: aiSetting,
    task,
    preferredModel,
  });

  if (!resolved) {
    throw new AiNotConfiguredError();
  }

  return createAiProvider(
    resolved.provider,
    resolveEnvApiKey(resolved.provider),
    resolved.model,
  );
}
