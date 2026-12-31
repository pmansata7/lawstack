import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CARTESIA_VOICE_ID,
  getCartesiaApiVersion,
  getCartesiaSttModel,
  getCartesiaTtsModel,
  getCartesiaVoiceId,
} from "../src/lib/voice/platform-voice-config.ts";

describe("intake Cartesia voice env config", () => {
  it("defaults to sonic-3.5, ink-whisper, 2024-11-13, and default voice id", () => {
    assert.equal(getCartesiaTtsModel({}), "sonic-3.5");
    assert.equal(getCartesiaSttModel({}), "ink-whisper");
    assert.equal(getCartesiaApiVersion({}), "2024-11-13");
    assert.equal(getCartesiaVoiceId({}), DEFAULT_CARTESIA_VOICE_ID);
  });

  it("reads valid Cartesia model, voice, and API version overrides from env", () => {
    const env = {
      INTAKE_CARTESIA_MODEL: "sonic-3",
      INTAKE_CARTESIA_STT_MODEL: "ink-whisper",
      INTAKE_CARTESIA_VOICE_ID: "custom-voice-id",
      INTAKE_CARTESIA_API_VERSION: "2024-06-10",
    };
    assert.equal(getCartesiaTtsModel(env), "sonic-3");
    assert.equal(getCartesiaSttModel(env), "ink-whisper");
    assert.equal(getCartesiaVoiceId(env), "custom-voice-id");
    assert.equal(getCartesiaApiVersion(env), "2024-06-10");
  });

  it("falls back to defaults when Cartesia model or API version is invalid", () => {
    assert.equal(
      getCartesiaTtsModel({ INTAKE_CARTESIA_MODEL: "unknown-model" }),
      "sonic-3.5",
    );
    assert.equal(
      getCartesiaSttModel({ INTAKE_CARTESIA_STT_MODEL: "whisper-1" }),
      "ink-whisper",
    );
    assert.equal(
      getCartesiaApiVersion({ INTAKE_CARTESIA_API_VERSION: "1999-01-01" }),
      "2024-11-13",
    );
  });
});