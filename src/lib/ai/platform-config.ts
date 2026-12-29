import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  mergePlatformEnvWithDb,
  type MergedPlatformEnvResult,
  type PlatformAiConfigRow,
} from "@/lib/ai/platform-config-core";

export const PLATFORM_AI_CONFIG_ID = "default";

const PLATFORM_CONFIG_CACHE_TTL_MS = 60_000;

interface CachedPlatformConfig {
  row: PlatformAiConfigRow | null;
  details: MergedPlatformEnvResult;
  expiresAt: number;
}

let cachedPlatformConfig: CachedPlatformConfig | null = null;
let inflightPlatformConfig: Promise<CachedPlatformConfig> | null = null;

function isMissingPlatformTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  if (code === "P2021" || code === "P2022") return true;
  const msg = "message" in error ? String(error.message) : "";
  return msg.includes("platform_ai_config") && msg.includes("does not exist");
}

export function invalidatePlatformAiConfigCache(): void {
  cachedPlatformConfig = null;
  inflightPlatformConfig = null;
}

export function seedPlatformAiConfigCache(
  row: PlatformAiConfigRow | null,
): MergedPlatformEnvResult {
  const details = mergePlatformEnvWithDb(row, process.env);
  cachedPlatformConfig = {
    row,
    details,
    expiresAt: Date.now() + PLATFORM_CONFIG_CACHE_TTL_MS,
  };
  inflightPlatformConfig = null;
  return details;
}

async function loadPlatformConfigWithTtl(): Promise<CachedPlatformConfig> {
  const now = Date.now();
  if (cachedPlatformConfig && cachedPlatformConfig.expiresAt > now) {
    return cachedPlatformConfig;
  }

  if (inflightPlatformConfig) {
    return inflightPlatformConfig;
  }

  const pending = (async () => {
    let row: PlatformAiConfigRow | null = null;
    try {
      row = await prisma.platformAiConfig.findUnique({
        where: { id: PLATFORM_AI_CONFIG_ID },
      });
    } catch (error) {
      if (!isMissingPlatformTableError(error)) {
        throw error;
      }
    }

    const details = mergePlatformEnvWithDb(row, process.env);
    const entry: CachedPlatformConfig = {
      row,
      details,
      expiresAt: Date.now() + PLATFORM_CONFIG_CACHE_TTL_MS,
    };
    cachedPlatformConfig = entry;
    return entry;
  })().finally(() => {
    inflightPlatformConfig = null;
  });

  inflightPlatformConfig = pending;
  return pending;
}

export const readPlatformAiConfigRow = cache(
  async function readPlatformAiConfigRow(): Promise<PlatformAiConfigRow | null> {
    const entry = await loadPlatformConfigWithTtl();
    return entry.row;
  },
);

export const getEffectivePlatformEnvDetails = cache(
  async function getEffectivePlatformEnvDetails(): Promise<MergedPlatformEnvResult> {
    const entry = await loadPlatformConfigWithTtl();
    return entry.details;
  },
);

export const getEffectivePlatformEnv = cache(
  async function getEffectivePlatformEnv(): Promise<NodeJS.ProcessEnv> {
    const details = await getEffectivePlatformEnvDetails();
    return details.env;
  },
);
