/** Set when the user taps Talk so mic start stays on the same user gesture. */
let pendingTalkGesture = false;

export function markIntakeTalkFromUserGesture(): void {
  pendingTalkGesture = true;
}

export function consumeIntakeTalkFromUserGesture(): boolean {
  if (!pendingTalkGesture) return false;
  pendingTalkGesture = false;
  return true;
}