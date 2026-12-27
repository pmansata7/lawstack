import "server-only";

import { prisma } from "@/lib/prisma";
import {
  mergePlatformEnvWithDb,
  type MergedPlatformEnvResult,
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

export async function getEffectivePlatformEnvDetails(): Promise<MergedPlatformEnvResult> {
  const row = await readPlatformAiConfigRow();
  return mergePlatformEnvWithDb(row, process.env);
}

export async function getEffectivePlatformEnv(): Promise<NodeJS.ProcessEnv> {
  const details = await getEffectivePlatformEnvDetails();
  return details.env;
}
