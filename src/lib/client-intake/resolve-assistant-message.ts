import type { AdaptiveTurnParsed } from "../adaptive-intake/parse-adaptive-turn.ts";
import type { ClientIntakeQuestion, ClientIntakeSessionMessage } from "./types.ts";
import { buildIntakeTranscript } from "./transcript.ts";

const DEFAULT_COMPLETE_MESSAGE =
  "Thank you. Your legal team will review what you shared and follow up if anything else is needed.";

export function resolveIntakeAssistantMessage(
  parsed: Pick<AdaptiveTurnParsed, "assistantMessage">,
  nextQuestions: Array<Pick<ClientIntakeQuestion, "prompt">>,
  complete: boolean,
): string {
  const fromModel = parsed.assistantMessage?.trim();
  if (fromModel) return fromModel;
  if (complete) return DEFAULT_COMPLETE_MESSAGE;
  if (nextQuestions[0]?.prompt) {
    return `Thanks for sharing that. ${nextQuestions[0].prompt}`;
  }
  return "Thanks — when you're ready, share a bit more detail.";
}

/** Pure turn persistence: user line + assistant reply appended for storage and transcript. */
export function intakeMessagesAfterTurn(
  prior: ClientIntakeSessionMessage[],
  options: {
    userContent?: string | null;
    parsed: Pick<AdaptiveTurnParsed, "assistantMessage">;
    nextQuestions: ClientIntakeQuestion[];
    complete: boolean;
  },
): { messages: ClientIntakeSessionMessage[]; assistantMessage: string } {
  const messages = [...prior];
  if (options.userContent?.trim()) {
    messages.push({ role: "user", content: options.userContent.trim() });
  }
  const assistantMessage = resolveIntakeAssistantMessage(
    options.parsed,
    options.nextQuestions,
    options.complete,
  );
  messages.push({ role: "assistant", content: assistantMessage });
  return { messages, assistantMessage };
}

export function intakeTranscriptFromMessages(
  messages: ClientIntakeSessionMessage[],
): ReturnType<typeof buildIntakeTranscript> {
  return buildIntakeTranscript(messages);
}