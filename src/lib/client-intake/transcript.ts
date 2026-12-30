import type { ClientIntakeSessionMessage } from "@/lib/client-intake/types";

export type IntakeTranscriptEntry = {
  role: "user" | "assistant";
  text: string;
};

export const INTAKE_WELCOME_MESSAGE =
  "I'm here to help you tell your story. Share what happened in your own words, and I'll ask a few follow-up questions if we need more detail.";

/** Hides the canned welcome row once real turns exist (UI only; server transcript unchanged). */
export function visibleTranscriptEntries(
  entries: IntakeTranscriptEntry[],
): IntakeTranscriptEntry[] {
  return entries.filter(
    (entry, index) =>
      !(
        index === 0 &&
        entry.role === "assistant" &&
        entry.text === INTAKE_WELCOME_MESSAGE &&
        entries.length > 1
      ),
  );
}

function formatStoredUserLine(content: string): string {
  if (content.startsWith("Narrative:")) {
    return content.replace(/^Narrative:\s*/, "").trim();
  }
  const qa = content.match(/^Q \(.*\): (.+)\nA: ([\s\S]+)$/);
  if (qa) {
    return qa[2].trim();
  }
  return content.trim();
}

export function buildIntakeTranscript(
  raw: ClientIntakeSessionMessage[] | null | undefined,
): IntakeTranscriptEntry[] {
  const entries: IntakeTranscriptEntry[] = [
    { role: "assistant", text: INTAKE_WELCOME_MESSAGE },
  ];
  for (const msg of raw ?? []) {
    if (msg.role === "assistant" && msg.content.trim()) {
      entries.push({ role: "assistant", text: msg.content.trim() });
    } else if (msg.role === "user" && msg.content.trim()) {
      entries.push({ role: "user", text: formatStoredUserLine(msg.content) });
    }
  }
  return entries;
}