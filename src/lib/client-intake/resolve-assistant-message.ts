import type { AdaptiveTurnParsed } from "../adaptive-intake/parse-adaptive-turn.ts";
import type { ClientIntakeQuestion, ClientIntakeSessionMessage } from "./types.ts";
import { intakeAssistantMessageFallback } from "./assistant-message.ts";
import { buildIntakeTranscript } from "./transcript.ts";

export function resolveIntakeAssistantMessage(
  parsed: Pick<AdaptiveTurnParsed, "assistantMessage">,
  nextQuestions: Array<Pick<ClientIntakeQuestion, "prompt">>,
  complete: boolean,
): string {
  const fromModel = parsed.assistantMessage?.trim();
  if (fromModel) return fromModel;
  return intakeAssistantMessageFallback(complete, nextQuestions as ClientIntakeQuestion[]);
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