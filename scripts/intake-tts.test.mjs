import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  buildCartesiaTtsRequestBody,
  resolveIntakeSttProvider,
  resolveIntakeTtsProvider,
  speechTranscript,
} from "../src/lib/voice/platform-voice-config.ts";

describe("platform voice provider routing", () => {
  it("uses Cartesia when CARTESIA_API_KEY is set", () => {
    assert.equal(
      resolveIntakeTtsProvider({
        CARTESIA_API_KEY: "sk_car_test",
        OPENAI_API_KEY: "sk-openai",
      }),
      "cartesia",
    );
    assert.equal(
      resolveIntakeSttProvider({
        CARTESIA_API_KEY: "sk_car_test",
        OPENAI_API_KEY: "sk-openai",
      }),
      "cartesia",
    );
  });

  it("never falls back to OpenAI when only OPENAI_API_KEY is set", () => {
    assert.equal(resolveIntakeTtsProvider({ OPENAI_API_KEY: "sk-openai" }), null);
    assert.equal(resolveIntakeSttProvider({ OPENAI_API_KEY: "sk-openai" }), null);
  });

  it("ignores legacy openai voice provider overrides and stays on Cartesia", () => {
    assert.equal(
      resolveIntakeTtsProvider({
        INTAKE_VOICE_PROVIDER: "openai",
        CARTESIA_API_KEY: "sk_car",
        OPENAI_API_KEY: "sk-openai",
      }),
      "cartesia",
    );
    assert.equal(
      resolveIntakeSttProvider({
        INTAKE_VOICE_PROVIDER: "openai",
        CARTESIA_API_KEY: "sk_car",
        OPENAI_API_KEY: "sk-openai",
      }),
      "cartesia",
    );
    assert.equal(
      resolveIntakeTtsProvider({
        INTAKE_TTS_PROVIDER: "openai",
        CARTESIA_API_KEY: "sk_car",
        OPENAI_API_KEY: "sk-openai",
      }),
      "cartesia",
    );
  });

  it("returns null when CARTESIA_API_KEY is missing", () => {
    assert.equal(
      resolveIntakeTtsProvider({
        INTAKE_TTS_PROVIDER: "cartesia",
        OPENAI_API_KEY: "sk-openai",
      }),
      null,
    );
  });
});

describe("buildCartesiaTtsRequestBody", () => {
  it("builds mp3 Sonic request with voice id and transcript cap", () => {
    const long = "a".repeat(5000);
    const body = buildCartesiaTtsRequestBody("Hello intake", {
      INTAKE_CARTESIA_MODEL: "sonic-3",
      INTAKE_CARTESIA_VOICE_ID: "voice-uuid",
    });
    assert.equal(body.model_id, "sonic-3");
    assert.equal(body.voice.id, "voice-uuid");
    assert.equal(body.output_format.container, "mp3");
    assert.equal(speechTranscript(long).length, 4096);
    assert.equal(body.transcript, "Hello intake");
  });
});

describe("intake TTS API routes use unified intake-tts facade", () => {
  const root = process.cwd();
  const read = (rel) => readFileSync(`${root}/${rel}`, "utf8");

  it("routes import synthesize helpers from intake-tts", () => {
    for (const rel of [
      "src/app/api/public/intake/[token]/voice/tts/route.ts",
      "src/app/api/public/intake/[token]/voice/tts/stream/route.ts",
    ]) {
      const src = read(rel);
      assert.match(src, /@\/lib\/voice\/intake-tts/);
      assert.doesNotMatch(src, /@\/lib\/voice\/openai-tts/);
    }
  });
});