/** Set when the user taps Talk so mic start stays on the same user gesture. */
let pendingTalkGesture = false;
let listenStarter: (() => void) | null = null;

export function markIntakeTalkFromUserGesture(): void {
  pendingTalkGesture = true;
}

export function consumeIntakeTalkFromUserGesture(): boolean {
  if (!pendingTalkGesture) return false;
  pendingTalkGesture = false;
  return true;
}

export function registerIntakeListenStarter(start: () => void): void {
  listenStarter = start;
}

export function unregisterIntakeListenStarter(): void {
  listenStarter = null;
}

/** Call synchronously from the Talk tab click handler after the panel mounts. */
export function startIntakeListenIfGestured(): boolean {
  if (!consumeIntakeTalkFromUserGesture() || !listenStarter) return false;
  listenStarter();
  return true;
}