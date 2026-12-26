import "server-only";

import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/security/secret-crypto";
import {
  createAiProvider,
  defaultModelForProvider,
  type AiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";
import {
  getPlatformCredentialsForProvider,
  hasPlatformCredentialsForProvider,
  mergePlatformAiConfig,
  type EffectivePlatformAiConfig,
  type PlatformAiConfigRow,
} from "@/lib/ai/platform-config-core";

export const PLATFORM_AI_CONFIG_ID = "default";

function isMissingPlatformTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  if (code === "P2021" || code === "P2022") return true;
  const msg = "message" in error ? String(error.message) : "";
  return msg.includes("platform_ai_config") && msg.includes("does not exist");
}

export async function readPlatformAiConfigRow(): Promise<PlatformAiConfigRow | null> {
  try {
    return await prisma.platformAiConfig.findUnique({
      where: { id: PLATFORM_AI_CONFIG_ID },
    });
  } catch (error) {
    if (isMissingPlatformTableError(error)) {
      return null;
    }
    throw error;
  }
}

export async function getEffectivePlatformAiConfig(): Promise<EffectivePlatformAiConfig> {
  const row = await readPlatformAiConfigRow();
  return mergePlatformAiConfig(row, process.env);
}

export async function createEffectivePlatformAiProvider(overrides?: {
  provider?: AiProvider;
  model?: string | null;
}): Promise<IAiProvider | null> {
  const config = await getEffectivePlatformAiConfig();
  const provider = overrides?.provider ?? config.defaultProvider;
  const creds = getPlatformCredentialsForProvider(config, provider);
  if (!creds) return null;

  const model =
    overrides?.model?.trim() ||
    config.defaultModel ||
    defaultModelForProvider(provider);

  return createAiProvider(provider, creds.apiKey, model, {
    awsSecretAccessKey: creds.awsSecretAccessKey,
    awsRegion: creds.awsRegion,
  });
}

export async function hasEffectivePlatformAiProvider(): Promise<boolean> {
  const config = await getEffectivePlatformAiConfig();
  return hasPlatformCredentialsForProvider(config, config.defaultProvider);
}

export async function getEffectiveOpenAiKey(
  organizationId?: string | null,
): Promise<string | null> {
  const [orgSetting, platformConfig] = await Promise.all([
    organizationId
      ? prisma.aiSetting.findUnique({
          where: { organizationId },
          select: { provider: true, apiKey: true },
        })
      : Promise.resolve(null),
    getEffectivePlatformAiConfig(),
  ]);

  if (orgSetting?.provider === "openai" && orgSetting.apiKey) {
    const decrypted = decryptSecret(orgSetting.apiKey);
    if (decrypted) return decrypted;
  }

  return platformConfig.openaiApiKey;
}

export async function getEffectiveGranolaKey(
  organizationId: string,
): Promise<string | null> {
  const [orgSetting, platformConfig] = await Promise.all([
    prisma.aiSetting.findUnique({
      where: { organizationId },
      select: { granolaApiKey: true },
    }),
    getEffectivePlatformAiConfig(),
  ]);

  const orgKey = decryptSecret(orgSetting?.granolaApiKey);
  if (orgKey) return orgKey;
  return platformConfig.granolaApiKey;
}
