import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getIntakeTtsModel, getIntakeTtsVoice } from "../src/lib/voice/platform-voice-config.ts";

describe("intake TTS env config", () => {
  const priorModel = process.env.INTAKE_TTS_MODEL;
  const priorVoice = process.env.INTAKE_TTS_VOICE;

  afterEach(() => {
    if (priorModel === undefined) delete process.env.INTAKE_TTS_MODEL;
    else process.env.INTAKE_TTS_MODEL = priorModel;
    if (priorVoice === undefined) delete process.env.INTAKE_TTS_VOICE;
    else process.env.INTAKE_TTS_VOICE = priorVoice;
  });

  it("defaults to tts-1-hd and nova", () => {
    delete process.env.INTAKE_TTS_MODEL;
    delete process.env.INTAKE_TTS_VOICE;
    assert.equal(getIntakeTtsModel(), "tts-1-hd");
    assert.equal(getIntakeTtsVoice(), "nova");
  });

  it("reads model and voice from env", () => {
    process.env.INTAKE_TTS_MODEL = "tts-1";
    process.env.INTAKE_TTS_VOICE = "shimmer";
    assert.equal(getIntakeTtsModel(), "tts-1");
    assert.equal(getIntakeTtsVoice(), "shimmer");
  });

  it("falls back when model env is invalid", () => {
    delete process.env.INTAKE_TTS_MODEL;
    process.env.INTAKE_TTS_MODEL = "unknown-model";
    assert.equal(getIntakeTtsModel(), "tts-1-hd");
  });

  it("falls back when voice env is invalid", () => {
    delete process.env.INTAKE_TTS_MODEL;
    process.env.INTAKE_TTS_VOICE = "not-a-voice";
    assert.equal(getIntakeTtsVoice(), "nova");
  });
});