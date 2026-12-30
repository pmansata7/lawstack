import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyCartesiaVoiceSelectChange,
  CARTESIA_STT_MODEL_OPTIONS,
  CARTESIA_TTS_MODEL_OPTIONS,
  CARTESIA_VOICE_PRESETS,
  CUSTOM_CARTESIA_VOICE_VALUE,
  DEFAULT_CARTESIA_VOICE_ID,
  isCustomCartesiaVoiceId,
  PLATFORM_VOICE_BACKEND_OPTIONS,
  resolveCartesiaVoiceSelectValue,
  VOICE_SETTING_AUTO_VALUE,
} from "../src/lib/voice/platform-voice-config.ts";

describe("Super Admin voice settings select helpers", () => {
  it("exports allowed backend, model, and preset options", () => {
    assert.deepEqual(PLATFORM_VOICE_BACKEND_OPTIONS, ["cartesia", "openai"]);
    assert.ok(CARTESIA_TTS_MODEL_OPTIONS.includes("sonic-3.5"));
    assert.ok(CARTESIA_STT_MODEL_OPTIONS.includes("ink-whisper"));
    assert.ok(
      CARTESIA_VOICE_PRESETS.some((p) => p.id === DEFAULT_CARTESIA_VOICE_ID),
    );
  });

  it("maps voice IDs and custom mode to select values", () => {
    assert.equal(
      resolveCartesiaVoiceSelectValue("", false),
      VOICE_SETTING_AUTO_VALUE,
    );
    assert.equal(
      resolveCartesiaVoiceSelectValue("   ", false),
      VOICE_SETTING_AUTO_VALUE,
    );
    assert.equal(
      resolveCartesiaVoiceSelectValue(DEFAULT_CARTESIA_VOICE_ID, false),
      DEFAULT_CARTESIA_VOICE_ID,
    );
    assert.equal(
      resolveCartesiaVoiceSelectValue(
        "11111111-2222-3333-4444-555555555555",
        false,
      ),
      CUSTOM_CARTESIA_VOICE_VALUE,
    );
    assert.equal(
      resolveCartesiaVoiceSelectValue("", true),
      CUSTOM_CARTESIA_VOICE_VALUE,
    );
  });

  it("enters custom mode from auto and from a preset", () => {
    const fromAuto = applyCartesiaVoiceSelectChange(
      CUSTOM_CARTESIA_VOICE_VALUE,
      "",
    );
    assert.deepEqual(fromAuto, { voiceId: "", customMode: true });
    assert.equal(
      resolveCartesiaVoiceSelectValue(fromAuto.voiceId, fromAuto.customMode),
      CUSTOM_CARTESIA_VOICE_VALUE,
    );

    const fromPreset = applyCartesiaVoiceSelectChange(
      CUSTOM_CARTESIA_VOICE_VALUE,
      DEFAULT_CARTESIA_VOICE_ID,
    );
    assert.deepEqual(fromPreset, { voiceId: "", customMode: true });
    assert.equal(
      resolveCartesiaVoiceSelectValue(
        fromPreset.voiceId,
        fromPreset.customMode,
      ),
      CUSTOM_CARTESIA_VOICE_VALUE,
    );
  });

  it("preserves an existing custom UUID when re-selecting custom mode", () => {
    const customUuid = "11111111-2222-3333-4444-555555555555";
    assert.equal(isCustomCartesiaVoiceId(customUuid), true);
    assert.equal(isCustomCartesiaVoiceId(DEFAULT_CARTESIA_VOICE_ID), false);
    assert.equal(isCustomCartesiaVoiceId(""), false);

    assert.deepEqual(
      applyCartesiaVoiceSelectChange(CUSTOM_CARTESIA_VOICE_VALUE, customUuid),
      { voiceId: customUuid, customMode: true },
    );
  });

  it("exits custom mode when switching to auto or a preset", () => {
    const customUuid = "11111111-2222-3333-4444-555555555555";
    assert.deepEqual(
      applyCartesiaVoiceSelectChange(VOICE_SETTING_AUTO_VALUE, customUuid),
      { voiceId: "", customMode: false },
    );
    assert.deepEqual(applyCartesiaVoiceSelectChange(null, customUuid), {
      voiceId: "",
      customMode: false,
    });
    assert.deepEqual(
      applyCartesiaVoiceSelectChange(DEFAULT_CARTESIA_VOICE_ID, customUuid),
      { voiceId: DEFAULT_CARTESIA_VOICE_ID, customMode: false },
    );
  });
});
