/** Safari/WebKit surfaces failed fetches as "Load failed" — not actionable for clients. */
export function publicIntakeFetchErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Something went wrong. Try again.";
  }
  const message = error.message.trim();
  const lowered = message.toLowerCase();
  if (
    lowered === "load failed" ||
    lowered === "failed to fetch" ||
    lowered.includes("networkerror") ||
    lowered.includes("network request failed")
  ) {
    return "The connection dropped before we could finish. Try sending your message again, or refresh the page if it keeps happening.";
  }
  return message || "Something went wrong. Try again.";
}