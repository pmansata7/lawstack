import {
  createAiProvider,
  hasPlatformAiCredentials,
  resolveEnvApiKey,
  resolvePlatformAiConfig,
  type IAiProvider,
} from "@/lib/ai/provider";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  resolveIntakeSttProvider,
  resolveIntakeTtsProvider,
} from "@/lib/voice/platform-voice-config";

/** Shown to clients when platform intake AI is not configured on the deployment. */
export const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

export class PlatformClientIntakeNotConfiguredError extends Error {
  constructor() {
    super(
      "Platform client intake AI is not configured. Configure a platform AI key in Super Admin (/admin) or set AI_PROVIDER and the matching API key in the server environment.",
    );
    this.name = "PlatformClientIntakeNotConfiguredError";
  }
}

export async function isPlatformClientIntakeAiConfigured(): Promise<boolean> {
  const effectiveEnv = await getEffectivePlatformEnv();
  return hasPlatformAiCredentials(effectiveEnv);
}

export async function isPlatformIntakeTtsConfigured(): Promise<boolean> {
  const effectiveEnv = await getEffectivePlatformEnv();
  return resolveIntakeTtsProvider(effectiveEnv) !== null;
}

export async function isPlatformIntakeSttConfigured(): Promise<boolean> {
  const effectiveEnv = await getEffectivePlatformEnv();
  return resolveIntakeSttProvider(effectiveEnv) !== null;
}

/** @deprecated Use isPlatformIntakeTtsConfigured */
export async function isPlatformOpenAiTtsConfigured(): Promise<boolean> {
  return isPlatformIntakeTtsConfigured();
}

/**
 * Public client intake only — always uses Lawstack platform credentials (Super Admin DB config or env), never org AiSetting.
 */
export async function resolvePlatformClientIntakeProvider(): Promise<IAiProvider> {
  const effectiveEnv = await getEffectivePlatformEnv();
  const resolved = resolvePlatformAiConfig({ env: effectiveEnv });
  if (!resolved) {
    throw new PlatformClientIntakeNotConfiguredError();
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