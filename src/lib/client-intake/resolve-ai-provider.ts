import {
  getProviderFromEnv,
  type AiProvider,
  type IAiProvider,
} from "@/lib/ai/provider";

/** Shown to clients when platform intake AI is not configured on the deployment. */
export const CLIENT_INTAKE_UNAVAILABLE_MESSAGE =
  "Intake is temporarily unavailable. Please contact your law firm directly.";

export class PlatformClientIntakeNotConfiguredError extends Error {
  constructor() {
    super(
      "Platform client intake AI is not configured. Set AI_PROVIDER and the matching API key (OPENAI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY) in the server environment.",
    );
    this.name = "PlatformClientIntakeNotConfiguredError";
  }
}

function hasPlatformAiCredentials(): boolean {
  const provider = (process.env.AI_PROVIDER ?? "openai") as AiProvider;
  if (provider === "bedrock") {
    return Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY,
    );
  }
  return Boolean(
    process.env.OPENAI_API_KEY ??
      process.env.OPENROUTER_API_KEY ??
      process.env.ANTHROPIC_API_KEY,
  );
}

export function isPlatformClientIntakeAiConfigured(): boolean {
  return hasPlatformAiCredentials();
}

export function isPlatformOpenAiTtsConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

/**
 * Public client intake only — always uses Lawstack deployment env keys, never org AiSetting.
 */
export function resolvePlatformClientIntakeProvider(): IAiProvider {
  if (!hasPlatformAiCredentials()) {
    throw new PlatformClientIntakeNotConfiguredError();
  }
  return getProviderFromEnv();
}