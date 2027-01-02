import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  intakeSpeechCoversQuestion,
  intakeSpeechIncludesQuestion,
  resolveIntakeTurnSpeechForWeb,
  splitTextForSpeech,
} from "../src/lib/client-intake/voice-speech.ts";
import {
  DEFAULT_BARGE_IN_CONFIG,
  DEFAULT_LISTENING_VAD_CONFIG,
  VOICE_PANEL_BARGE_IN_CONFIG,
  createAdaptiveBargeInState,
  stepAdaptiveBargeIn,
} from "../src/lib/client-intake/voice-vad.ts";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("web voice speech resolution", () => {
  it("reads the follow-up question even when spokenMessage is only an acknowledgement", () => {
    const speech = resolveIntakeTurnSpeechForWeb({
      assistantMessage: "Thanks — I have that noted.",
      spokenMessage: "Thanks — noted.",
      nextQuestion: {
        id: "witnesses",
        prompt: "Who else saw what happened?",
        whyItMatters: "Witnesses help confirm the timeline.",
      },
    });
    assert.ok(speech?.includes("Thanks — noted."));
    assert.ok(
      speech?.includes("Who else saw what happened? Witnesses help confirm the timeline."),
    );
  });

  it("does not repeat a paraphrased follow-up question that was already asked", () => {
    const assistant =
      "Thanks — I have the date noted. Who else was there when it happened?";
    const speech = resolveIntakeTurnSpeechForWeb({
      assistantMessage: assistant,
      spokenMessage: "Thanks — I have the date noted.",
      nextQuestion: {
        id: "witnesses",
        prompt: "Who else saw what happened?",
        whyItMatters: "Witnesses help confirm the timeline.",
      },
    });
    assert.equal(speech, assistant);
    assert.equal(
      intakeSpeechCoversQuestion(assistant, "Who else saw what happened?"),
      true,
    );
    assert.equal(
      intakeSpeechCoversQuestion("Thanks — I have that noted.", "Who else saw what happened?"),
      false,
    );
  });

  it("does not repeat the question when the spoken line already asks it", () => {
    const speech = resolveIntakeTurnSpeechForWeb({
      assistantMessage: "Who else saw what happened?",
      spokenMessage: "Who else saw what happened?",
      nextQuestion: {
        id: "witnesses",
        prompt: "Who else saw what happened?",
      },
    });
    assert.equal(speech, "Who else saw what happened?");
    assert.equal(
      intakeSpeechIncludesQuestion("Who else saw what happened?", "Who else saw what happened?"),
      true,
    );
  });

  it("falls back to the question or null when there is no assistant text", () => {
    assert.equal(
      resolveIntakeTurnSpeechForWeb({
        nextQuestion: { id: "damages", prompt: "What losses did you suffer?" },
      }),
      "What losses did you suffer?",
    );
    assert.equal(resolveIntakeTurnSpeechForWeb({}), null);
  });
});

describe("browser speech chunking", () => {
  it("splits long replies into short sequential chunks so Chrome does not cut them off", () => {
    const long = Array.from(
      { length: 12 },
      (_, i) => `Sentence number ${i + 1} explains another detail of the matter.`,
    ).join(" ");
    const chunks = splitTextForSpeech(long, 120);
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 120, `chunk too long: ${chunk.length}`);
    }
    assert.ok(chunks.join(" ").includes("Sentence number 12"));
    assert.deepEqual(splitTextForSpeech("  Short reply.  "), ["Short reply."]);
  });
});

describe("adaptive hands-free barge-in", () => {
  it("triggers reliably for normal steady speech levels without self-poisoning the baseline", () => {
    for (const speechRms of [0.03, 0.05, 0.06, 0.08, 0.11]) {
      let state = createAdaptiveBargeInState(0);
      // 400ms of quiet room / low AEC residual before user speaks
      for (let t = 50; t <= 400; t += 50) {
        const res = stepAdaptiveBargeIn(state, 0.005, t, VOICE_PANEL_BARGE_IN_CONFIG);
        state = res.state;
        assert.equal(res.triggered, false);
      }

      let triggeredAt = null;
      for (let t = 450; t <= 800; t += 50) {
        const res = stepAdaptiveBargeIn(state, speechRms, t, VOICE_PANEL_BARGE_IN_CONFIG);
        state = res.state;
        if (res.triggered) {
          triggeredAt = t;
          break;
        }
      }
      assert.ok(
        triggeredAt !== null && triggeredAt - 450 <= 250,
        `expected speech RMS ${speechRms} to trigger promptly, got ${triggeredAt}`,
      );
    }
  });

  it("ignores steady ambient/echo floor and brief spikes, then triggers when user speaks louder", () => {
    let state = createAdaptiveBargeInState(0);
    // Steady moderate ambient/echo floor of 0.018 for 1 second must not false-trigger
    for (let t = 50; t <= 1000; t += 50) {
      const res = stepAdaptiveBargeIn(state, 0.018, t, VOICE_PANEL_BARGE_IN_CONFIG);
      state = res.state;
      assert.equal(res.triggered, false);
    }

    // Brief 50ms echo spike must not trigger
    let spike = stepAdaptiveBargeIn(state, 0.06, 1050, VOICE_PANEL_BARGE_IN_CONFIG);
    assert.equal(spike.triggered, false);
    spike = stepAdaptiveBargeIn(spike.state, 0.015, 1100, VOICE_PANEL_BARGE_IN_CONFIG);
    assert.equal(spike.triggered, false);
    assert.equal(spike.state.aboveSinceMs, null);
    state = spike.state;

    // Sustained user speech at 0.05 over the 0.018 floor triggers cleanly
    let triggered = false;
    for (let t = 1150; t <= 1450; t += 50) {
      const res = stepAdaptiveBargeIn(state, 0.05, t, VOICE_PANEL_BARGE_IN_CONFIG);
      state = res.state;
      if (res.triggered) {
        triggered = true;
        break;
      }
    }
    assert.equal(triggered, true);
  });

  it("tolerates brief inter-syllable dips via hysteresis and handles speech starting during grace", () => {
    let state = createAdaptiveBargeInState(0);
    // User starts talking immediately during the 250ms grace window at 0.05
    for (let t = 50; t <= 200; t += 50) {
      const res = stepAdaptiveBargeIn(state, 0.05, t, VOICE_PANEL_BARGE_IN_CONFIG);
      state = res.state;
      assert.equal(res.triggered, false);
    }
    // After grace ends, speech with a brief consonant dip (0.024) still triggers
    const frames = [0.05, 0.05, 0.024, 0.05, 0.05];
    let triggered = false;
    for (let i = 0; i < frames.length; i += 1) {
      const res = stepAdaptiveBargeIn(state, frames[i], 250 + i * 50, VOICE_PANEL_BARGE_IN_CONFIG);
      state = res.state;
      if (res.triggered) {
        triggered = true;
        break;
      }
    }
    assert.equal(triggered, true);
  });
});

describe("voice response timing and playback wiring", () => {
  it("stops listening promptly and keeps hands-free barge-in responsive", () => {
    assert.ok(DEFAULT_LISTENING_VAD_CONFIG.silenceDurationMs <= 1000);
    assert.ok(VOICE_PANEL_BARGE_IN_CONFIG.graceMs <= 350);
    assert.ok(VOICE_PANEL_BARGE_IN_CONFIG.threshold <= 0.03);
    assert.ok(VOICE_PANEL_BARGE_IN_CONFIG.holdMs <= 250);
    assert.ok(VOICE_PANEL_BARGE_IN_CONFIG.threshold <= DEFAULT_BARGE_IN_CONFIG.threshold);
    assert.ok(
      VOICE_PANEL_BARGE_IN_CONFIG.threshold <= DEFAULT_LISTENING_VAD_CONFIG.speechThreshold + 0.01,
    );
  });

  it("reads the current question on Talk entry and starts speaking as soon as the reply streams", () => {
    const panel = read("src/components/client-intake/public-intake-voice-panel.tsx");
    assert.match(panel, /VOICE_PANEL_BARGE_IN_CONFIG/);
    assert.match(panel, /resolveIntakeTurnSpeechForWeb/);
    assert.match(panel, /intakeSpeechCoversQuestion/);
    assert.match(panel, /startTalkFromGesture/);
    assert.match(panel, /promptSpeechText/);
    assert.match(panel, /earlySpeechRef/);
    assert.match(panel, /splitTextForSpeech/);
    assert.match(panel, /unlockIntakeAudioFromGesture/);
    assert.match(panel, /stopIntakeAudioPlayback/);
    assert.match(panel, /listeningRef/);
    assert.match(panel, /stopListening\(\{ discard: true \}\)/);
    assert.match(panel, /Read the reply aloud the moment it finishes streaming/);
    assert.match(panel, /armedAnalyser/);
    assert.match(panel, /silentSink\.connect\(ctx\.destination\)/);
    assert.match(panel, /stepAdaptiveBargeIn/);
    assert.match(panel, /bargeInActive/);
    assert.match(panel, /getWarmMic/);
    assert.match(panel, /cancelBrowserSpeech/);
    assert.match(panel, /muteBrowserUtterances/);
    assert.match(panel, /utterance\.volume = 0/);

    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(flow, /unlockIntakeAudioFromGesture\(\)/);
    assert.match(flow, /addEventListener\("pointerdown", unlock/);
    assert.match(flow, /if \(mode === "talk"\) return;/);
  });

  it("reuses one unlocked DOM audio element and falls back from streaming playback", () => {
    const unlock = read("src/lib/client-intake/intake-audio-unlock.ts");
    assert.match(unlock, /document\.createElement\("audio"\)/);
    assert.match(unlock, /playsinline/);
    assert.match(unlock, /getIntakeAudioElement/);
    assert.match(unlock, /__lawstackIntakeAudioElement/);

    const playback = read("src/lib/client-intake/intake-tts-playback.ts");
    assert.match(playback, /getIntakeAudioElement/);
    assert.match(playback, /markIntakeAudioUnlocked/);
    assert.match(playback, /stopIntakeAudioPlayback/);
    assert.match(playback, /audio\.muted = true/);
    assert.match(playback, /audio\.srcObject = null/);
    assert.match(playback, /"retry_buffered"/);
    assert.match(playback, /audio\.src = objectUrl/);
    assert.match(playback, /addEventListener\("ended"/);
    assert.match(playback, /__lawstackIntakeAudioPlaybackSeq/);
  });
});
