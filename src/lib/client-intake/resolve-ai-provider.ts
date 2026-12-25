import {
  createAiProvider,
  resolveEnvProviderConfig,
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

export function isPlatformClientIntakeAiConfigured(): boolean {
  return resolveEnvProviderConfig() !== null;
}

export function isPlatformOpenAiTtsConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

/**
 * Public client intake only — always uses Lawstack deployment env keys, never org AiSetting.
 */
export function resolvePlatformClientIntakeProvider(): IAiProvider {
  const resolved = resolveEnvProviderConfig();
  if (!resolved) {
    throw new PlatformClientIntakeNotConfiguredError();
  }
  return createAiProvider(resolved.provider, resolved.apiKey, resolved.model);
}