import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";
import { getEffectivePlatformAiConfig } from "@/lib/ai/platform-config";
import {
  resolveEffectiveAiSelection,
  type AiTaskKind,
} from "@/lib/ai/platform-config-core";

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "AI is not configured for this workspace. Please contact your Lawstack administrator.",
    );
    this.name = "AiNotConfiguredError";
  }
}

export async function getAiProviderForOrganization(
  organizationId: string,
  preferredModel?: string | null,
  task: AiTaskKind = "drafting",
): Promise<IAiProvider> {
  const [aiSetting, platformConfig] = await Promise.all([
    prisma.aiSetting.findUnique({
      where: { organizationId },
    }),
    getEffectivePlatformAiConfig(),
  ]);

  const resolved = resolveEffectiveAiSelection({
    orgSetting: aiSetting,
    platformConfig,
    task,
    preferredModel,
  });

  if (!resolved) {
    throw new AiNotConfiguredError();
  }

  return createAiProvider(resolved.provider, resolved.apiKey, resolved.model, {
    awsSecretAccessKey: resolved.awsSecretAccessKey,
    awsRegion: resolved.awsRegion,
  });
}
