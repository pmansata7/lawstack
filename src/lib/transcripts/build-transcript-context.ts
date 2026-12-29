import "server-only";

import type { CaseTranscript } from "@prisma/client";
import {
  formatSegmentsForPrompt,
  type TranscriptSegment,
} from "@/lib/transcripts/format-segments";

const PER_TRANSCRIPT_CHAR_LIMIT = 30_000;
const TOTAL_TRANSCRIPT_CHAR_LIMIT = 90_000;

export function buildTranscriptsContextForIntake(
  transcripts: CaseTranscript[],
): string {
  if (transcripts.length === 0) return "";

  const header = `Case meeting / call transcripts (${transcripts.length}):\n\n`;
  let used = header.length;
  const parts: string[] = [header];

  for (let i = 0; i < transcripts.length; i++) {
    const t = transcripts[i];
    const segments = t.segments as TranscriptSegment[] | null;
    let formatted = formatSegmentsForPrompt(
      t.title,
      t.content,
      segments,
      t.summary,
    );
    if (formatted.length > PER_TRANSCRIPT_CHAR_LIMIT) {
      formatted = `${formatted.slice(0, PER_TRANSCRIPT_CHAR_LIMIT)}\n… [truncated]`;
    }

    const separator = i === 0 ? "" : "\n\n---\n\n";
    const remaining = TOTAL_TRANSCRIPT_CHAR_LIMIT - used - separator.length;
    if (remaining <= 200) {
      parts.push(
        `\n… [${transcripts.length - i} additional transcript(s) omitted due to length limit.]`,
      );
      break;
    }

    const slice =
      formatted.length > remaining
        ? `${formatted.slice(0, remaining)}\n… [truncated]`
        : formatted;
    parts.push(`${separator}${slice}`);
    used += separator.length + slice.length;
  }

  return parts.join("");
}
