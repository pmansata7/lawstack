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
    assert.match(panel, /baselineSamples/);
    assert.match(panel, /adaptiveThreshold/);
    assert.match(panel, /cancelBrowserSpeech/);
    assert.match(panel, /muteBrowserUtterances/);
    assert.match(panel, /utterance\.volume = 0/);

    const flow = read("src/components/client-intake/public-intake-flow.tsx");
    assert.match(flow, /unlockIntakeAudioFromGesture\(\)/);
    assert.match(flow, /addEventListener\("pointerdown", unlock/);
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
  });
});
