import { after } from "next/server";

/**
 * Schedules non-blocking post-response work via Next.js `after()`.
 * Falls back to a detached fire-and-forget task when called outside
 * a Next.js request scope (e.g., CLI scripts or unit tests).
 */
export function scheduleAfter(
  task: () => Promise<void> | void,
  label = "background task",
): void {
  const run = async () => {
    try {
      await task();
    } catch (error) {
      console.warn(`[scheduleAfter] ${label} failed:`, error);
    }
  };

  try {
    after(run);
  } catch {
    void run();
  }
}
