/**
 * Keeps an overflow scroll container pinned to the latest intake message.
 * Uses instant scroll while assistant text is streaming so smooth animations
 * do not lag behind token deltas.
 */
export function stickThreadScrollToBottom(
  container: HTMLElement | null | undefined,
  options?: { streaming?: boolean },
): void {
  if (!container) return;
  const behavior = options?.streaming ? "auto" : "smooth";
  container.scrollTo({ top: container.scrollHeight, behavior });
}