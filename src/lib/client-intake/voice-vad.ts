/**
 * Pure voice-activity detection (VAD), hands-free barge-in, and STT routing
 * helpers for browser Talk mode. Zero DOM/AudioContext dependencies so every
 * state transition is deterministically unit-testable.
 */

export type ListeningVadConfig = {
  /** RMS level above which audio counts as active human speech. */
  speechThreshold: number;
  /** RMS level below which audio counts as silence (hysteresis < speechThreshold). */
  silenceThreshold: number;
  /** Minimum total active speech duration before silence can trigger auto-stop. */
  minSpeechMs: number;
  /** Continuous quiet duration after speech before auto-stopping and sending. */
  silenceDurationMs: number;
  /** Safety cap for a single utterance. */
  maxDurationMs: number;
};

export const DEFAULT_LISTENING_VAD_CONFIG: ListeningVadConfig = {
  speechThreshold: 0.024,
  silenceThreshold: 0.015,
  minSpeechMs: 200,
  // Stop shortly after the speaker finishes without clipping brief mid-sentence pauses.
  silenceDurationMs: 950,
  maxDurationMs: 90_000,
};

export type ListeningVadState = {
  startedAtMs: number;
  lastTickMs: number;
  speechAccumulatedMs: number;
  hasSpeech: boolean;
  silenceStartedAtMs: number | null;
};

export function createListeningVadState(nowMs: number): ListeningVadState {
  return {
    startedAtMs: nowMs,
    lastTickMs: nowMs,
    speechAccumulatedMs: 0,
    hasSpeech: false,
    silenceStartedAtMs: null,
  };
}

export type ListeningVadAction = "continue" | "stop_and_send";

export function stepListeningVad(
  state: ListeningVadState,
  rms: number,
  nowMs: number,
  config: ListeningVadConfig = DEFAULT_LISTENING_VAD_CONFIG,
): { state: ListeningVadState; action: ListeningVadAction } {
  const dt = Math.max(0, nowMs - state.lastTickMs);
  let speechAccumulatedMs = state.speechAccumulatedMs;
  let hasSpeech = state.hasSpeech;
  let silenceStartedAtMs = state.silenceStartedAtMs;

  if (rms >= config.speechThreshold) {
    speechAccumulatedMs += dt;
    if (speechAccumulatedMs >= config.minSpeechMs) {
      hasSpeech = true;
    }
    silenceStartedAtMs = null;
  } else if (hasSpeech && rms < config.silenceThreshold) {
    if (silenceStartedAtMs === null) {
      silenceStartedAtMs = nowMs;
    }
  } else if (rms >= config.silenceThreshold) {
    // Soft trailing syllable between silence and speech thresholds: don't cut off yet.
    silenceStartedAtMs = null;
  }

  const nextState: ListeningVadState = {
    startedAtMs: state.startedAtMs,
    lastTickMs: nowMs,
    speechAccumulatedMs,
    hasSpeech,
    silenceStartedAtMs,
  };

  if (nowMs - state.startedAtMs >= config.maxDurationMs) {
    return { state: nextState, action: "stop_and_send" };
  }

  if (
    hasSpeech &&
    silenceStartedAtMs !== null &&
    nowMs - silenceStartedAtMs >= config.silenceDurationMs
  ) {
    return { state: nextState, action: "stop_and_send" };
  }

  return { state: nextState, action: "continue" };
}

export type BargeInConfig = {
  /** Grace period after TTS begins before mic energy can trigger an interrupt. */
  graceMs: number;
  /** Sustained RMS threshold (higher than quiet room / AEC residual) to interrupt. */
  threshold: number;
  /** Continuous duration above threshold required to trigger barge-in. */
  holdMs: number;
};

export const DEFAULT_BARGE_IN_CONFIG: BargeInConfig = {
  graceMs: 400,
  threshold: 0.055,
  holdMs: 220,
};

/**
 * Barge-in settings for the live Talk panel: quick to respond when the client
 * starts talking over the agent, while the grace window avoids the first frame
 * of TTS playback self-triggering.
 */
export const VOICE_PANEL_BARGE_IN_CONFIG: BargeInConfig = {
  graceMs: 250,
  // Match the listening VAD speech threshold so any voice level that can send
  // an answer also interrupts the agent when spoken over it.
  threshold: 0.024,
  holdMs: 180,
};

export type BargeInState = {
  armedAtMs: number;
  aboveSinceMs: number | null;
};

export function createBargeInState(nowMs: number): BargeInState {
  return {
    armedAtMs: nowMs,
    aboveSinceMs: null,
  };
}

export function stepBargeInDetector(
  state: BargeInState,
  rms: number,
  nowMs: number,
  config: BargeInConfig = DEFAULT_BARGE_IN_CONFIG,
): { state: BargeInState; triggered: boolean } {
  if (nowMs - state.armedAtMs < config.graceMs) {
    return { state: { ...state, aboveSinceMs: null }, triggered: false };
  }

  if (rms >= config.threshold) {
    const aboveSinceMs = state.aboveSinceMs ?? nowMs;
    const triggered = nowMs - aboveSinceMs >= config.holdMs;
    return {
      state: { armedAtMs: state.armedAtMs, aboveSinceMs },
      triggered,
    };
  }

  return {
    state: { armedAtMs: state.armedAtMs, aboveSinceMs: null },
    triggered: false,
  };
}

export type AdaptiveBargeInState = BargeInState & {
  /** Smoothed ambient / speaker-echo RMS floor tracked only outside speech bursts. */
  baselineRms: number;
};

export function createAdaptiveBargeInState(
  nowMs: number,
  initialBaselineRms = 0,
): AdaptiveBargeInState {
  return {
    armedAtMs: nowMs,
    aboveSinceMs: null,
    baselineRms: Math.max(0, initialBaselineRms),
  };
}

/**
 * Computes the adaptive barge-in threshold from the tracked quiet/echo floor.
 * Stays at `config.threshold` in quiet rooms and caps at 0.09 so normal speech
 * can always interrupt even in noisy environments.
 */
export function computeAdaptiveBargeInThreshold(
  baselineRms: number,
  config: BargeInConfig = VOICE_PANEL_BARGE_IN_CONFIG,
): number {
  if (!Number.isFinite(baselineRms) || baselineRms <= 0) {
    return config.threshold;
  }
  return Math.max(config.threshold, Math.min(0.09, baselineRms * 1.5 + 0.008));
}

/**
 * Adaptive hands-free barge-in step with release hysteresis.
 *
 * Critically, `baselineRms` is frozen whenever a speech burst is in progress
 * (`aboveSinceMs !== null`) so the speaker's own voice never pollutes the noise
 * floor and pushes the threshold above itself before `holdMs` completes.
 */
export function stepAdaptiveBargeIn(
  state: AdaptiveBargeInState,
  rms: number,
  nowMs: number,
  config: BargeInConfig = VOICE_PANEL_BARGE_IN_CONFIG,
): { state: AdaptiveBargeInState; triggered: boolean; threshold: number } {
  const safeRms = Number.isFinite(rms) && rms > 0 ? rms : 0;

  if (nowMs - state.armedAtMs < config.graceMs) {
    // Gently learn ambient/echo floor during grace without jumping to a speech peak
    // if the user already started talking during the grace window.
    const nextBaseline =
      state.baselineRms * 0.84 + Math.min(safeRms, config.threshold) * 0.16;
    return {
      state: {
        armedAtMs: state.armedAtMs,
        aboveSinceMs: null,
        baselineRms: nextBaseline,
      },
      triggered: false,
      threshold: computeAdaptiveBargeInThreshold(nextBaseline, config),
    };
  }

  const threshold = computeAdaptiveBargeInThreshold(state.baselineRms, config);
  const releaseThreshold = threshold * 0.75;
  const isCandidateSpeech =
    safeRms >= threshold ||
    (state.aboveSinceMs !== null && safeRms >= releaseThreshold);

  if (isCandidateSpeech) {
    const aboveSinceMs = state.aboveSinceMs ?? nowMs;
    const triggered = nowMs - aboveSinceMs >= config.holdMs;
    return {
      state: {
        armedAtMs: state.armedAtMs,
        aboveSinceMs,
        baselineRms: state.baselineRms,
      },
      triggered,
      threshold,
    };
  }

  const nextBaseline = state.baselineRms * 0.85 + safeRms * 0.15;
  return {
    state: {
      armedAtMs: state.armedAtMs,
      aboveSinceMs: null,
      baselineRms: nextBaseline,
    },
    triggered: false,
    threshold,
  };
}

/**
 * Computes normalized RMS energy in [0, 1] from AnalyserNode time-domain bytes
 * (`getByteTimeDomainData`, centered at 128) or float samples (`[-1, 1]`).
 */
export function computeRmsEnergy(samples: Uint8Array | Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  if (samples instanceof Uint8Array) {
    for (let i = 0; i < samples.length; i += 1) {
      const normalized = (samples[i]! - 128) / 128;
      sumSq += normalized * normalized;
    }
  } else {
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i]!;
      sumSq += s * s;
    }
  }
  return Math.sqrt(sumSq / samples.length);
}

/**
 * Prefer high-accuracy server STT (Cartesia ink-whisper / OpenAI Whisper) over
 * browser Web Speech Recognition whenever server STT and MediaRecorder are
 * available — browser Web Speech frequently mangles proper nouns and city names.
 */
export function shouldPreferServerStt(options: {
  sttAvailable: boolean;
  hasMediaRecorder: boolean;
}): boolean {
  return options.sttAvailable && options.hasMediaRecorder;
}
