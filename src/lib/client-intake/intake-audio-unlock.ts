/**
 * Unlock HTML5 audio playback after a user gesture (e.g. Talk tab tap) and keep
 * one reusable <audio> element for all intake TTS playback.
 *
 * Reusing the same element that was unlocked inside the gesture is what lets
 * Safari/iOS (and strict Chrome autoplay policies) play server TTS audio that is
 * fetched asynchronously after the gesture has ended.
 */

let unlocked = false;
let unlocking = false;
let audioElement: HTMLAudioElement | null = null;
let silentWavDataUri: string | null = null;

type IntakeAudioGlobal = typeof globalThis & {
  __lawstackIntakeAudioElement?: HTMLAudioElement | null;
  __lawstackIntakeAudioUnlocked?: boolean;
  __lawstackIntakeAudioUnlocking?: boolean;
};

function audioGlobal(): IntakeAudioGlobal | null {
  if (typeof window === "undefined") return null;
  return window as unknown as IntakeAudioGlobal;
}

function buildSilentWavDataUri(): string {
  if (silentWavDataUri) return silentWavDataUri;

  const sampleRate = 8000;
  const sampleCount = 400; // 50ms of 8-bit mono silence
  const buffer = new ArrayBuffer(44 + sampleCount);
  const view = new DataView(buffer);
  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + sampleCount, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeAscii(36, "data");
  view.setUint32(40, sampleCount, true);
  const bytes = new Uint8Array(buffer);
  bytes.fill(128, 44);

  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  silentWavDataUri = `data:audio/wav;base64,${btoa(binary)}`;
  return silentWavDataUri;
}

/** Returns the shared, DOM-attached audio element used for all intake playback. */
export function getIntakeAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const g = audioGlobal();
  const shared = audioElement ?? g?.__lawstackIntakeAudioElement ?? null;
  if (shared && shared.isConnected) {
    audioElement = shared;
    if (g) g.__lawstackIntakeAudioElement = shared;
    return shared;
  }

  const el = document.createElement("audio");
  el.setAttribute("playsinline", "");
  el.setAttribute("webkit-playsinline", "");
  el.setAttribute("aria-hidden", "true");
  el.preload = "auto";
  el.style.position = "fixed";
  el.style.left = "-9999px";
  el.style.width = "0";
  el.style.height = "0";
  el.style.opacity = "0";
  el.style.pointerEvents = "none";
  document.body.appendChild(el);
  audioElement = el;
  if (g) g.__lawstackIntakeAudioElement = el;
  return el;
}

function isAudioUnlocked(): boolean {
  return unlocked || Boolean(audioGlobal()?.__lawstackIntakeAudioUnlocked);
}

function isAudioUnlocking(): boolean {
  return unlocking || Boolean(audioGlobal()?.__lawstackIntakeAudioUnlocking);
}

export function markIntakeAudioUnlocked(): void {
  unlocked = true;
  const g = audioGlobal();
  if (g) g.__lawstackIntakeAudioUnlocked = true;
}

export function isIntakeAudioUnlocked(): boolean {
  return isAudioUnlocked();
}

export function unlockIntakeAudioFromGesture(): void {
  if (typeof window === "undefined" || isAudioUnlocked() || isAudioUnlocking()) return;
  const audio = getIntakeAudioElement();
  if (!audio) return;

  // Some browsers allow playback without an explicit unlock — don't clobber an
  // active TTS playback (blob URL) that is already using the shared element.
  if (
    (audio.src && audio.src.startsWith("blob:")) ||
    (!audio.paused && audio.currentTime > 0)
  ) {
    markIntakeAudioUnlocked();
    return;
  }

  unlocking = true;
  const g = audioGlobal();
  if (g) g.__lawstackIntakeAudioUnlocking = true;
  const finishUnlock = () => {
    unlocking = false;
    if (g) g.__lawstackIntakeAudioUnlocking = false;
  };
  try {
    audio.pause();
    audio.muted = false;
    audio.src = buildSilentWavDataUri();
    audio.volume = 0.01;
    const playPromise = audio.play();
    if (playPromise) {
      void playPromise
        .then(() => {
          markIntakeAudioUnlocked();
          audio.volume = 1;
        })
        .catch(() => {
          audio.volume = 1;
        })
        .finally(finishUnlock);
    } else {
      markIntakeAudioUnlocked();
      audio.volume = 1;
      finishUnlock();
    }
  } catch {
    audio.volume = 1;
    finishUnlock();
  }
}
