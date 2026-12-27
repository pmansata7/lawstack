import { prisma } from "@/lib/prisma";
import {
  createAiProvider,
  resolveEnvApiKey,
  resolvePlatformAiConfig,
  type AiTaskKind,
  type IAiProvider,
} from "@/lib/ai/provider";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "AI is not configured on this platform deployment. Please contact your Lawstack administrator.",
    );
    this.name = "AiNotConfiguredError";
  }
}

/**
 * Resolves the AI provider for an organization using platform credentials
 * (Super Admin DB overrides merged over server environment variables),
 * honoring any Super Admin per-org model routing override.
 */
export async function getAiProviderForOrganization(
  organizationId: string,
  preferredModel?: string | null,
  task: AiTaskKind = "default",
): Promise<IAiProvider> {
  const [aiSetting, effectiveEnv] = await Promise.all([
    prisma.aiSetting.findUnique({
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
    }),
    getEffectivePlatformEnv(),
  ]);

  const resolved = resolvePlatformAiConfig({
    orgRouting: aiSetting,
    task,
    preferredModel,
    env: effectiveEnv,
  });

  if (!resolved) {
    throw new AiNotConfiguredError();
  }

  return createAiProvider(
    resolved.provider,
    resolveEnvApiKey(resolved.provider, effectiveEnv),
    resolved.model,
    {
      awsSecretAccessKey: effectiveEnv.AWS_SECRET_ACCESS_KEY?.trim(),
      awsRegion: effectiveEnv.AWS_REGION?.trim(),
    },
  );
}
