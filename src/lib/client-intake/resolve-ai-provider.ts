import { type IAiProvider } from "@/lib/ai/provider";
import {
  createEffectivePlatformAiProvider,
  getEffectivePlatformAiConfig,
  hasEffectivePlatformAiProvider,
} from "@/lib/ai/platform-config";

/** Shown to clients when platform intake AI is not configured on the deployment. */
export const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

export class PlatformClientIntakeNotConfiguredError extends Error {
  constructor() {
    super(
      "Platform client intake AI is not configured. Configure a platform AI provider key in Super Admin (/admin) or set AI_PROVIDER and the matching API key in the server environment.",
    );
    this.name = "PlatformClientIntakeNotConfiguredError";
  }
}

export async function isPlatformClientIntakeAiConfigured(): Promise<boolean> {
  return hasEffectivePlatformAiProvider();
}

export async function isPlatformOpenAiTtsConfigured(): Promise<boolean> {
  const config = await getEffectivePlatformAiConfig();
  return Boolean(config.openaiApiKey);
}

/**
 * Public client intake only — always uses Lawstack platform credentials (Super Admin DB config or env), never org AiSetting.
 */
export async function resolvePlatformClientIntakeProvider(): Promise<IAiProvider> {
  const provider = await createEffectivePlatformAiProvider();
  if (!provider) {
    throw new PlatformClientIntakeNotConfiguredError();
  }
  return provider;
}