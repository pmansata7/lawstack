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
  intakeVoiceProvider: string | null;
  intakeCartesiaModel: string | null;
  intakeCartesiaSttModel: string | null;
  intakeCartesiaVoiceId: string | null;
  intakeCartesiaApiVersion: string | null;
  intakeOpenAiTtsModel: string | null;
  intakeOpenAiTtsVoice: string | null;
  resendApiKey: string | null;
  emailFrom: string | null;
  emailReplyTo: string | null;
  supabaseAuthHookSecret: string | null;
  twilioAccountSid: string | null;
  twilioAuthToken: string | null;
  twilioPhoneNumber: string | null;
  twilioWebhookBaseUrl: string | null;
  updatedByEmail?: string | null;
  updatedAt?: Date | string | null;
}

export interface PlatformProviderCredentialStatus {
  configured: boolean;
  source: CredentialSource;
  hasDbKey: boolean;
  hasEnvKey: boolean;
}

export interface PlatformVoiceSettingsStatus {
  voiceProvider: string | null;
  cartesiaModel: string | null;
  cartesiaSttModel: string | null;
  cartesiaVoiceId: string | null;
  cartesiaApiVersion: string | null;
  openAiTtsModel: string | null;
  openAiTtsVoice: string | null;
}

export interface PlatformEmailSettingsStatus {
  from: string | null;
  replyTo: string | null;
  resend: PlatformProviderCredentialStatus;
  supabaseAuthHook: PlatformProviderCredentialStatus;
}

export interface PlatformTwilioSettingsStatus {
  phoneNumber: string | null;
  webhookBaseUrl: string | null;
  credentials: PlatformProviderCredentialStatus;
}

export interface MergedPlatformEnvResult {
  env: NodeJS.ProcessEnv;
  sources: {
    openai: CredentialSource;
    openrouter: CredentialSource;
    cartesia: CredentialSource;
    anthropic: CredentialSource;
    bedrock: CredentialSource;
    resend: CredentialSource;
    twilio: CredentialSource;
    supabaseAuthHook: CredentialSource;
  };
  hasDbKeys: {
    openai: boolean;
    openrouter: boolean;
    cartesia: boolean;
    anthropic: boolean;
    bedrock: boolean;
    resend: boolean;
    twilio: boolean;
    supabaseAuthHook: boolean;
  };
  hasEnvKeys: {
    openai: boolean;
    openrouter: boolean;
    cartesia: boolean;
    anthropic: boolean;
    bedrock: boolean;
    resend: boolean;
    twilio: boolean;
    supabaseAuthHook: boolean;
  };
  voice: PlatformVoiceSettingsStatus;
  email: PlatformEmailSettingsStatus;
  twilio: PlatformTwilioSettingsStatus;
  awsRegion: string;
  dedicatedEncryptionKey: boolean;
  updatedByEmail: string | null;
  updatedAt: string | null;
}

function mergePlainString(
  dbValue: string | null | undefined,
  envValue: string | null,
  envKey: string,
  merged: NodeJS.ProcessEnv,
): CredentialSource {
  const db = dbValue?.trim() || null;
  if (db) {
    merged[envKey] = db;
    return "database";
  }
  if (envValue) {
    return "env";
  }
  return "none";
}

function mergeSecret(
  dbEncrypted: string | null | undefined,
  envPlain: string | null,
  envKey: string,
  merged: NodeJS.ProcessEnv,
  cryptoOptions?: { secrets?: string[] },
): { source: CredentialSource; hasDb: boolean; hasEnv: boolean } {
  const dbPlain = decryptSecret(dbEncrypted, cryptoOptions);
  if (dbPlain) {
    merged[envKey] = dbPlain;
    return {
      source: "database",
      hasDb: true,
      hasEnv: Boolean(envPlain),
    };
  }
  return {
    source: envPlain ? "env" : "none",
    hasDb: Boolean(dbEncrypted?.trim()),
    hasEnv: Boolean(envPlain),
  };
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

  const openai = mergeSecret(
    dbRow?.openaiApiKey,
    baseEnv.OPENAI_API_KEY?.trim() || null,
    "OPENAI_API_KEY",
    merged,
    cryptoOptions,
  );
  const openrouter = mergeSecret(
    dbRow?.openrouterApiKey,
    baseEnv.OPENROUTER_API_KEY?.trim() || null,
    "OPENROUTER_API_KEY",
    merged,
    cryptoOptions,
  );
  const cartesia = mergeSecret(
    dbRow?.cartesiaApiKey,
    baseEnv.CARTESIA_API_KEY?.trim() || null,
    "CARTESIA_API_KEY",
    merged,
    cryptoOptions,
  );
  const anthropic = mergeSecret(
    dbRow?.anthropicApiKey,
    baseEnv.ANTHROPIC_API_KEY?.trim() || null,
    "ANTHROPIC_API_KEY",
    merged,
    cryptoOptions,
  );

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

  mergePlainString(
    dbRow?.intakeVoiceProvider,
    baseEnv.INTAKE_VOICE_PROVIDER?.trim() || null,
    "INTAKE_VOICE_PROVIDER",
    merged,
  );
  mergePlainString(
    dbRow?.intakeCartesiaModel,
    baseEnv.INTAKE_CARTESIA_MODEL?.trim() || null,
    "INTAKE_CARTESIA_MODEL",
    merged,
  );
  mergePlainString(
    dbRow?.intakeCartesiaSttModel,
    baseEnv.INTAKE_CARTESIA_STT_MODEL?.trim() || null,
    "INTAKE_CARTESIA_STT_MODEL",
    merged,
  );
  mergePlainString(
    dbRow?.intakeCartesiaVoiceId,
    baseEnv.INTAKE_CARTESIA_VOICE_ID?.trim() || null,
    "INTAKE_CARTESIA_VOICE_ID",
    merged,
  );
  mergePlainString(
    dbRow?.intakeCartesiaApiVersion,
    baseEnv.INTAKE_CARTESIA_API_VERSION?.trim() || null,
    "INTAKE_CARTESIA_API_VERSION",
    merged,
  );
  mergePlainString(
    dbRow?.intakeOpenAiTtsModel,
    baseEnv.INTAKE_TTS_MODEL?.trim() || null,
    "INTAKE_TTS_MODEL",
    merged,
  );
  mergePlainString(
    dbRow?.intakeOpenAiTtsVoice,
    baseEnv.INTAKE_TTS_VOICE?.trim() || null,
    "INTAKE_TTS_VOICE",
    merged,
  );

  const resend = mergeSecret(
    dbRow?.resendApiKey,
    baseEnv.RESEND_API_KEY?.trim() || null,
    "RESEND_API_KEY",
    merged,
    cryptoOptions,
  );
  mergePlainString(dbRow?.emailFrom, baseEnv.EMAIL_FROM?.trim() || null, "EMAIL_FROM", merged);
  mergePlainString(
    dbRow?.emailReplyTo,
    baseEnv.EMAIL_REPLY_TO?.trim() || null,
    "EMAIL_REPLY_TO",
    merged,
  );
  const supabaseAuthHook = mergeSecret(
    dbRow?.supabaseAuthHookSecret,
    baseEnv.SUPABASE_AUTH_HOOK_SECRET?.trim() || null,
    "SUPABASE_AUTH_HOOK_SECRET",
    merged,
    cryptoOptions,
  );

  const envTwilioSid = baseEnv.TWILIO_ACCOUNT_SID?.trim() || null;
  const envTwilioToken = baseEnv.TWILIO_AUTH_TOKEN?.trim() || null;
  const dbTwilioSid = decryptSecret(dbRow?.twilioAccountSid, cryptoOptions);
  const dbTwilioToken = decryptSecret(dbRow?.twilioAuthToken, cryptoOptions);
  const dbTwilioReady = Boolean(dbTwilioSid && dbTwilioToken);
  const envTwilioReady = Boolean(envTwilioSid && envTwilioToken);
  if (dbTwilioReady) {
    merged.TWILIO_ACCOUNT_SID = dbTwilioSid ?? undefined;
    merged.TWILIO_AUTH_TOKEN = dbTwilioToken ?? undefined;
  }
  const twilioSource: CredentialSource = dbTwilioReady
    ? "database"
    : envTwilioReady
      ? "env"
      : "none";

  mergePlainString(
    dbRow?.twilioPhoneNumber,
    baseEnv.TWILIO_PHONE_NUMBER?.trim() || null,
    "TWILIO_PHONE_NUMBER",
    merged,
  );
  mergePlainString(
    dbRow?.twilioWebhookBaseUrl,
    baseEnv.TWILIO_WEBHOOK_BASE_URL?.trim() || null,
    "TWILIO_WEBHOOK_BASE_URL",
    merged,
  );

  const awsRegion =
    dbRow?.awsRegion?.trim() || baseEnv.AWS_REGION?.trim() || "us-east-1";
  merged.AWS_REGION = awsRegion;

  const updatedAt = dbRow?.updatedAt
    ? typeof dbRow.updatedAt === "string"
      ? dbRow.updatedAt
      : dbRow.updatedAt.toISOString()
    : null;

  const credentialStatus = (
    source: CredentialSource,
    hasDb: boolean,
    hasEnv: boolean,
  ): PlatformProviderCredentialStatus => ({
    configured: source !== "none",
    source,
    hasDbKey: hasDb,
    hasEnvKey: hasEnv,
  });

  return {
    env: merged,
    sources: {
      openai: openai.source,
      openrouter: openrouter.source,
      cartesia: cartesia.source,
      anthropic: anthropic.source,
      bedrock: dbBedrockReady ? "database" : envBedrockReady ? "env" : "none",
      resend: resend.source,
      twilio: twilioSource,
      supabaseAuthHook: supabaseAuthHook.source,
    },
    hasDbKeys: {
      openai: openai.hasDb,
      openrouter: openrouter.hasDb,
      cartesia: cartesia.hasDb,
      anthropic: anthropic.hasDb,
      bedrock: dbBedrockReady || Boolean(dbAwsAccess || dbAwsSecret),
      resend: resend.hasDb,
      twilio: dbTwilioReady || Boolean(dbTwilioSid || dbTwilioToken),
      supabaseAuthHook: supabaseAuthHook.hasDb,
    },
    hasEnvKeys: {
      openai: openai.hasEnv,
      openrouter: openrouter.hasEnv,
      cartesia: cartesia.hasEnv,
      anthropic: anthropic.hasEnv,
      bedrock: envBedrockReady,
      resend: resend.hasEnv,
      twilio: envTwilioReady,
      supabaseAuthHook: supabaseAuthHook.hasEnv,
    },
    voice: {
      voiceProvider: merged.INTAKE_VOICE_PROVIDER?.trim() || null,
      cartesiaModel: merged.INTAKE_CARTESIA_MODEL?.trim() || null,
      cartesiaSttModel: merged.INTAKE_CARTESIA_STT_MODEL?.trim() || null,
      cartesiaVoiceId: merged.INTAKE_CARTESIA_VOICE_ID?.trim() || null,
      cartesiaApiVersion: merged.INTAKE_CARTESIA_API_VERSION?.trim() || null,
      openAiTtsModel: merged.INTAKE_TTS_MODEL?.trim() || null,
      openAiTtsVoice: merged.INTAKE_TTS_VOICE?.trim() || null,
    },
    email: {
      from: merged.EMAIL_FROM?.trim() || null,
      replyTo: merged.EMAIL_REPLY_TO?.trim() || null,
      resend: credentialStatus(resend.source, resend.hasDb, resend.hasEnv),
      supabaseAuthHook: credentialStatus(
        supabaseAuthHook.source,
        supabaseAuthHook.hasDb,
        supabaseAuthHook.hasEnv,
      ),
    },
    twilio: {
      phoneNumber: merged.TWILIO_PHONE_NUMBER?.trim() || null,
      webhookBaseUrl: merged.TWILIO_WEBHOOK_BASE_URL?.trim() || null,
      credentials: credentialStatus(
        twilioSource,
        dbTwilioReady || Boolean(dbTwilioSid || dbTwilioToken),
        envTwilioReady,
      ),
    },
    awsRegion,
    dedicatedEncryptionKey: isDedicatedEncryptionKeyConfigured(baseEnv),
    updatedByEmail: dbRow?.updatedByEmail ?? null,
    updatedAt,
  };
}