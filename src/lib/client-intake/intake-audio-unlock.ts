/** Unlock HTML5 audio playback after a user gesture (e.g. Talk tab tap). */
let unlocked = false;

export function unlockIntakeAudioFromGesture(): void {
  if (unlocked || typeof window === "undefined") return;
  const silent =
    "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAA==";
  const audio = new Audio(silent);
  audio.volume = 0.01;
  void audio.play().then(
    () => {
      unlocked = true;
    },
    () => {
      /* ignore — TTS may still use speechSynthesis */
    },
  );
}