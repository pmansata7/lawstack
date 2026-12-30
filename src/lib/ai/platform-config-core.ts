import {
  decryptSecret,
  isDedicatedEncryptionKeyConfigured,
} from "../security/secret-crypto.ts";

export type CredentialSource = "database" | "env" | "none";

export interface PlatformAiConfigRow {
  defaultProvider: string | null;
  defaultModel: string | null;
  openaiApiKey: string | null;
  openrouterApiKey: string | null;
  cartesiaApiKey: string | null;
  anthropicApiKey: string | null;
  awsAccessKeyId: string | null;
  awsSecretAccessKey: string | null;
  awsRegion: string | null;
  updatedByEmail?: string | null;
  updatedAt?: Date | string | null;
}

export interface PlatformProviderCredentialStatus {
  configured: boolean;
  source: CredentialSource;
  hasDbKey: boolean;
  hasEnvKey: boolean;
}

export interface MergedPlatformEnvResult {
  env: NodeJS.ProcessEnv;
  sources: {
    openai: CredentialSource;
    openrouter: CredentialSource;
    cartesia: CredentialSource;
    anthropic: CredentialSource;
    bedrock: CredentialSource;
  };
  hasDbKeys: {
    openai: boolean;
    openrouter: boolean;
    cartesia: boolean;
    anthropic: boolean;
    bedrock: boolean;
  };
  hasEnvKeys: {
    openai: boolean;
    openrouter: boolean;
    cartesia: boolean;
    anthropic: boolean;
    bedrock: boolean;
  };
  awsRegion: string;
  dedicatedEncryptionKey: boolean;
  updatedByEmail: string | null;
  updatedAt: string | null;
}

/**
 * Merges decrypted Super Admin DB overrides onto a copy of server process.env.
 * DB values override env vars; null DB values fall back cleanly to env vars.
 */
export function mergePlatformEnvWithDb(
  dbRow: PlatformAiConfigRow | null | undefined,
  baseEnv: NodeJS.ProcessEnv = process.env,
  cryptoOptions?: { secrets?: string[] },
): MergedPlatformEnvResult {
  const merged: NodeJS.ProcessEnv = { ...baseEnv };

  const dbProvider = dbRow?.defaultProvider?.trim() || null;
  if (dbProvider) {
    merged.AI_PROVIDER = dbProvider;
  }

  const dbModel = dbRow?.defaultModel?.trim() || null;
  if (dbModel) {
    merged.AI_MODEL = dbModel;
  }

  const dbOpenai = decryptSecret(dbRow?.openaiApiKey, cryptoOptions);
  const envOpenai = baseEnv.OPENAI_API_KEY?.trim() || null;
  if (dbOpenai) {
    merged.OPENAI_API_KEY = dbOpenai;
  }

  const dbOpenrouter = decryptSecret(dbRow?.openrouterApiKey, cryptoOptions);
  const envOpenrouter = baseEnv.OPENROUTER_API_KEY?.trim() || null;
  if (dbOpenrouter) {
    merged.OPENROUTER_API_KEY = dbOpenrouter;
  }

  const dbCartesia = decryptSecret(dbRow?.cartesiaApiKey, cryptoOptions);
  const envCartesia = baseEnv.CARTESIA_API_KEY?.trim() || null;
  if (dbCartesia) {
    merged.CARTESIA_API_KEY = dbCartesia;
  }

  const dbAnthropic = decryptSecret(dbRow?.anthropicApiKey, cryptoOptions);
  const envAnthropic = baseEnv.ANTHROPIC_API_KEY?.trim() || null;
  if (dbAnthropic) {
    merged.ANTHROPIC_API_KEY = dbAnthropic;
  }

  const dbAwsAccess = decryptSecret(dbRow?.awsAccessKeyId, cryptoOptions);
  const dbAwsSecret = decryptSecret(dbRow?.awsSecretAccessKey, cryptoOptions);
  const envAwsAccess = baseEnv.AWS_ACCESS_KEY_ID?.trim() || null;
  const envAwsSecret = baseEnv.AWS_SECRET_ACCESS_KEY?.trim() || null;

  const dbBedrockReady = Boolean(dbAwsAccess && dbAwsSecret);
  const envBedrockReady = Boolean(envAwsAccess && envAwsSecret);

  if (dbBedrockReady) {
    merged.AWS_ACCESS_KEY_ID = dbAwsAccess!;
    merged.AWS_SECRET_ACCESS_KEY = dbAwsSecret!;
  }

  const awsRegion =
    dbRow?.awsRegion?.trim() || baseEnv.AWS_REGION?.trim() || "us-east-1";
  merged.AWS_REGION = awsRegion;

  const updatedAt = dbRow?.updatedAt
    ? typeof dbRow.updatedAt === "string"
      ? dbRow.updatedAt
      : dbRow.updatedAt.toISOString()
    : null;

  return {
    env: merged,
    sources: {
      openai: dbOpenai ? "database" : envOpenai ? "env" : "none",
      openrouter: dbOpenrouter ? "database" : envOpenrouter ? "env" : "none",
      cartesia: dbCartesia ? "database" : envCartesia ? "env" : "none",
      anthropic: dbAnthropic ? "database" : envAnthropic ? "env" : "none",
      bedrock: dbBedrockReady ? "database" : envBedrockReady ? "env" : "none",
    },
    hasDbKeys: {
      openai: Boolean(dbOpenai),
      openrouter: Boolean(dbOpenrouter),
      cartesia: Boolean(dbCartesia),
      anthropic: Boolean(dbAnthropic),
      bedrock: dbBedrockReady || Boolean(dbAwsAccess || dbAwsSecret),
    },
    hasEnvKeys: {
      openai: Boolean(envOpenai),
      openrouter: Boolean(envOpenrouter),
      cartesia: Boolean(envCartesia),
      anthropic: Boolean(envAnthropic),
      bedrock: envBedrockReady,
    },
    awsRegion,
    dedicatedEncryptionKey: isDedicatedEncryptionKeyConfigured(baseEnv),
    updatedByEmail: dbRow?.updatedByEmail ?? null,
    updatedAt,
  };
}
