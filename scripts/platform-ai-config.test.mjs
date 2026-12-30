import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "../src/lib/security/secret-crypto.ts";
import { mergePlatformEnvWithDb } from "../src/lib/ai/platform-config-core.ts";
import { resolvePlatformAiConfig } from "../src/lib/ai/provider.ts";

describe("secret-crypto AES-256-GCM helpers", () => {
  const secrets = ["primary-encryption-secret", "fallback-service-role-key"];

  it("encrypts and decrypts secrets cleanly with random IVs", () => {
    const first = encryptSecret("sk-test-123456", { secrets });
    const second = encryptSecret("sk-test-123456", { secrets });

    assert.ok(first && second);
    assert.equal(isEncryptedSecret(first), true);
    assert.notEqual(first, second);
    assert.equal(first.includes("sk-test-123456"), false);

    assert.equal(decryptSecret(first, { secrets }), "sk-test-123456");
    assert.equal(decryptSecret(second, { secrets }), "sk-test-123456");
  });

  it("is idempotent on already-encrypted values and backward-compatible with legacy plaintext", () => {
    const encrypted = encryptSecret("sk-ant-live", { secrets });
    assert.equal(encryptSecret(encrypted, { secrets }), encrypted);
    assert.equal(
      decryptSecret("sk-legacy-plaintext", { secrets }),
      "sk-legacy-plaintext",
    );
    assert.equal(decryptSecret("   ", { secrets }), null);
    assert.equal(encryptSecret("   ", { secrets }), null);
  });

  it("supports seamless secret introduction by trying fallback candidate secrets", () => {
    const encryptedWithOldSecret = encryptSecret("sk-ant-old", {
      secrets: ["fallback-service-role-key"],
    });
    assert.equal(
      decryptSecret(encryptedWithOldSecret, { secrets }),
      "sk-ant-old",
    );
  });

  it("returns null for tampered ciphertext or unknown secret", () => {
    const encrypted = encryptSecret("sk-secret", { secrets: ["only-secret"] });
    assert.ok(encrypted);
    assert.equal(
      decryptSecret(encrypted, { secrets: ["completely-different"] }),
      null,
    );
    const tampered = `${encrypted.slice(0, -2)}AA`;
    assert.equal(decryptSecret(tampered, { secrets: ["only-secret"] }), null);
  });
});

describe("mergePlatformEnvWithDb + resolvePlatformAiConfig integration", () => {
  const secrets = ["test-master-secret"];

  it("merges encrypted DB overrides over process.env and falls back when cleared", () => {
    const merged = mergePlatformEnvWithDb(
      {
        defaultProvider: "anthropic",
        defaultModel: "claude-sonnet-4-20250514",
        openaiApiKey: encryptSecret("sk-db-openai", { secrets }),
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: encryptSecret("sk-ant-db", { secrets }),
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
      },
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-env-openai",
        OPENROUTER_API_KEY: "sk-or-env",
      },
      { secrets },
    );

    assert.equal(merged.env.AI_PROVIDER, "anthropic");
    assert.equal(merged.env.AI_MODEL, "claude-sonnet-4-20250514");
    assert.equal(merged.env.OPENAI_API_KEY, "sk-db-openai");
    assert.equal(merged.env.OPENROUTER_API_KEY, "sk-or-env");
    assert.equal(merged.env.ANTHROPIC_API_KEY, "sk-ant-db");

    assert.equal(merged.sources.openai, "database");
    assert.equal(merged.hasDbKeys.openai, true);
    assert.equal(merged.hasEnvKeys.openai, true);
    assert.equal(merged.sources.openrouter, "env");
    assert.equal(merged.sources.anthropic, "database");
    assert.equal(merged.sources.bedrock, "none");

    const resolved = resolvePlatformAiConfig({ env: merged.env });
    assert.deepEqual(resolved, {
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      temperature: 0.7,
      usedOrgRouting: false,
    });
  });

  it("handles Bedrock credentials requiring both access key and secret key", () => {
    const partial = mergePlatformEnvWithDb(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: null,
        awsRegion: "us-west-2",
      },
      {},
      { secrets },
    );
    assert.equal(partial.sources.bedrock, "none");
    assert.equal(partial.awsRegion, "us-west-2");

    const full = mergePlatformEnvWithDb(
      {
        defaultProvider: "bedrock",
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: encryptSecret("AKIA123", { secrets }),
        awsSecretAccessKey: encryptSecret("SECRET456", { secrets }),
        awsRegion: "us-west-2",
      },
      {},
      { secrets },
    );
    assert.equal(full.sources.bedrock, "database");
    assert.equal(full.env.AWS_ACCESS_KEY_ID, "AKIA123");
    assert.equal(full.env.AWS_SECRET_ACCESS_KEY, "SECRET456");
    assert.equal(full.env.AWS_REGION, "us-west-2");
  });

  it("merges voice, email, and Twilio integration settings from the database", () => {
    const merged = mergePlatformEnvWithDb(
      {
        defaultProvider: null,
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        cartesiaApiKey: encryptSecret("sk_car_db", { secrets }),
        anthropicApiKey: null,
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
        intakeVoiceProvider: "cartesia",
        intakeCartesiaModel: "sonic-3.5",
        resendApiKey: encryptSecret("re_db", { secrets }),
        emailFrom: "Lawstack <hi@test.com>",
        twilioAccountSid: encryptSecret("ACdb", { secrets }),
        twilioAuthToken: encryptSecret("tok_db", { secrets }),
        twilioPhoneNumber: "+15551234567",
        twilioWebhookBaseUrl: "https://app.test",
      },
      {
        RESEND_API_KEY: "re_env",
        TWILIO_ACCOUNT_SID: "ACenv",
        TWILIO_AUTH_TOKEN: "tok_env",
      },
      { secrets },
    );

    assert.equal(merged.env.INTAKE_VOICE_PROVIDER, "cartesia");
    assert.equal(merged.env.INTAKE_CARTESIA_MODEL, "sonic-3.5");
    assert.equal(merged.env.RESEND_API_KEY, "re_db");
    assert.equal(merged.env.EMAIL_FROM, "Lawstack <hi@test.com>");
    assert.equal(merged.env.TWILIO_ACCOUNT_SID, "ACdb");
    assert.equal(merged.env.TWILIO_AUTH_TOKEN, "tok_db");
    assert.equal(merged.env.TWILIO_PHONE_NUMBER, "+15551234567");
    assert.equal(merged.env.TWILIO_WEBHOOK_BASE_URL, "https://app.test");
    assert.equal(merged.sources.resend, "database");
    assert.equal(merged.sources.twilio, "database");
    assert.equal(merged.email.resend.source, "database");
    assert.equal(merged.twilio.phoneNumber, "+15551234567");
  });

  it("does not mix DB Twilio SID with env auth token when only one DB field is set", () => {
    const merged = mergePlatformEnvWithDb(
      {
        defaultProvider: null,
        defaultModel: null,
        openaiApiKey: null,
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
        twilioAccountSid: encryptSecret("ACdb_only", { secrets }),
        twilioAuthToken: null,
      },
      {
        TWILIO_ACCOUNT_SID: "ACenv",
        TWILIO_AUTH_TOKEN: "tok_env",
      },
      { secrets },
    );

    assert.equal(merged.env.TWILIO_ACCOUNT_SID, "ACenv");
    assert.equal(merged.env.TWILIO_AUTH_TOKEN, "tok_env");
    assert.equal(merged.sources.twilio, "env");
  });
});
