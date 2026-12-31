import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { mergePlatformEnvWithDb } from "../src/lib/ai/platform-config-core.ts";
import {
  OpenAIProvider,
  createAiProvider,
  hasPlatformAiCredentials,
  hasPlatformCredentialsForProvider,
  isValidAiProvider,
  resolveEnvApiKey,
  resolvePlatformAiConfig,
} from "../src/lib/ai/provider.ts";
import {
  resolveIntakeSttProvider,
  resolveIntakeTtsProvider,
} from "../src/lib/voice/platform-voice-config.ts";
import { encryptSecret } from "../src/lib/security/secret-crypto.ts";

function walkSourceFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...walkSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("no direct OpenAI API key usage guard", () => {
  const root = process.cwd();

  it("strips OPENAI_API_KEY and openai overrides from merged platform env even when set in DB and process.env", () => {
    const secrets = ["test-secret"];
    const merged = mergePlatformEnvWithDb(
      {
        defaultProvider: "openai",
        defaultModel: null,
        openaiApiKey: encryptSecret("sk-db-openai-should-never-be-used", {
          secrets,
        }),
        openrouterApiKey: null,
        cartesiaApiKey: null,
        anthropicApiKey: null,
        awsAccessKeyId: null,
        awsSecretAccessKey: null,
        awsRegion: null,
        intakeVoiceProvider: "openai",
        intakeCartesiaModel: null,
        intakeCartesiaSttModel: null,
        intakeCartesiaVoiceId: null,
        intakeCartesiaApiVersion: null,
        intakeOpenAiTtsModel: "tts-1-hd",
        intakeOpenAiTtsVoice: "nova",
        resendApiKey: null,
        emailFrom: null,
        emailReplyTo: null,
        supabaseAuthHookSecret: null,
        twilioAccountSid: null,
        twilioAuthToken: null,
        twilioPhoneNumber: null,
        twilioWebhookBaseUrl: null,
      },
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-env-openai-should-never-be-used",
        INTAKE_VOICE_PROVIDER: "openai",
        INTAKE_TTS_PROVIDER: "openai",
        INTAKE_STT_PROVIDER: "openai",
        INTAKE_TTS_MODEL: "tts-1-hd",
        INTAKE_TTS_VOICE: "nova",
      },
      { secrets },
    );

    assert.equal(merged.env.OPENAI_API_KEY, undefined);
    assert.equal(merged.env.AI_PROVIDER, undefined);
    assert.equal(merged.env.INTAKE_VOICE_PROVIDER, undefined);
    assert.equal(merged.env.INTAKE_TTS_PROVIDER, undefined);
    assert.equal(merged.env.INTAKE_STT_PROVIDER, undefined);
    assert.equal(merged.env.INTAKE_TTS_MODEL, undefined);
    assert.equal(merged.env.INTAKE_TTS_VOICE, undefined);
  });

  it("never accepts or routes to direct openai provider even when OPENAI_API_KEY is present", () => {
    const env = {
      AI_PROVIDER: "openai",
      OPENAI_API_KEY: "sk-openai-only",
    };

    assert.equal(isValidAiProvider("openai"), false);
    assert.equal(hasPlatformCredentialsForProvider("openai", env), false);
    assert.equal(resolveEnvApiKey("openai", env), "");
    assert.equal(hasPlatformAiCredentials(env), false);
    assert.equal(resolvePlatformAiConfig({ env }), null);
    assert.equal(
      resolvePlatformAiConfig({
        env,
        orgRouting: {
          provider: "openai",
          model: "gpt-4o",
          analysisModel: null,
          draftingModel: null,
          temperature: 0.5,
        },
      }),
      null,
    );
    assert.throws(() => createAiProvider("openai", "sk-openai-only"), /Unknown AI provider/);
  });

  it("rejects direct api.openai.com baseURL in OpenAIProvider", async () => {
    const directProvider = new OpenAIProvider("sk-openai", "gpt-4o", {
      baseURL: "https://api.openai.com/v1",
    });
    await assert.rejects(
      () =>
        directProvider.generateCompletion([{ role: "user", content: "hello" }]),
      /Direct OpenAI API access is disabled/,
    );
  });

  it("never selects OpenAI for intake TTS or STT even when OPENAI_API_KEY and openai overrides are set", () => {
    const env = {
      OPENAI_API_KEY: "sk-openai-only",
      INTAKE_VOICE_PROVIDER: "openai",
      INTAKE_TTS_PROVIDER: "openai",
      INTAKE_STT_PROVIDER: "openai",
    };
    assert.equal(resolveIntakeTtsProvider(env), null);
    assert.equal(resolveIntakeSttProvider(env), null);
  });

  it("has no src/ files reading OPENAI_API_KEY or importing openai-tts", () => {
    assert.equal(
      existsSync(resolve(root, "src/lib/voice/openai-tts.ts")),
      false,
      "src/lib/voice/openai-tts.ts must not exist",
    );

    const srcFiles = walkSourceFiles(resolve(root, "src"));
    for (const file of srcFiles) {
      const rel = relative(root, file);
      const content = readFileSync(file, "utf8");

      assert.doesNotMatch(
        content,
        /openai-tts/,
        `${rel} must not reference openai-tts`,
      );

      if (rel === "src/lib/ai/platform-config-core.ts") {
        // Only allowed to strip OPENAI_API_KEY via `delete merged.OPENAI_API_KEY`.
        const keyMatches = content.match(/OPENAI_API_KEY/g) ?? [];
        assert.ok(keyMatches.length >= 1);
        assert.match(content, /delete merged\.OPENAI_API_KEY;/);
        assert.doesNotMatch(content, /baseEnv\.OPENAI_API_KEY/);
        assert.doesNotMatch(content, /process\.env\.OPENAI_API_KEY/);
      } else {
        assert.doesNotMatch(
          content,
          /OPENAI_API_KEY/,
          `${rel} must not reference OPENAI_API_KEY`,
        );
      }
    }
  });
});
