import { parseCompletionJson } from "../ai/parse-completion-json.ts";
import { StreamingJsonStringFieldExtractor } from "../ai/stream-json-field.ts";

export type AdaptiveTurnParsed = {
  complete?: boolean;
  assistantMessage?: string;
  spokenMessage?: string;
  spokenVariant?: string | null;
  coverage?: { answeredQuestionIds?: string[]; missingCategories?: string[] };
  nextQuestions?: Array<{ id: string; prompt: string; whyItMatters?: string }>;
  suggestedFacts?: Array<{ statement: string; category: string }>;
  suggestedTimeline?: Array<{ date?: string | null; title: string; description?: string }>;
  evidenceRequests?: Array<{ title: string; reason: string }>;
};

function extractJsonStringField(content: string, key: string): string | undefined {
  const extractor = new StreamingJsonStringFieldExtractor(key, {
    onDelta: () => {},
  });
  extractor.push(content);
  if (!extractor.isComplete) return undefined;
  const value = extractor.value.trim();
  return value ? value : undefined;
}

function extractBalancedJsonValue(content: string, key: string, openChar: "{" | "["): unknown {
  const closeChar = openChar === "{" ? "}" : "]";
  const keyPattern = new RegExp(`"${key}"\\s*:\\s*\\${openChar}`);
  const match = keyPattern.exec(content);
  if (!match) return undefined;

  const start = match.index + match[0].length - 1;
  let depth = 0;
  let inString = false;
  let escaping = false;

  for (let i = start; i < content.length; i += 1) {
    const ch = content[i];
    if (inString) {
      if (escaping) {
        escaping = false;
      } else if (ch === "\\") {
        escaping = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        const slice = content.slice(start, i + 1).replace(/,\s*([}\]])/g, "$1");
        try {
          return JSON.parse(slice);
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function recoverPartialAdaptiveJson(content: string): AdaptiveTurnParsed {
  const recovered: AdaptiveTurnParsed = {};
  const assistantMessage = extractJsonStringField(content, "assistantMessage");
  if (assistantMessage) recovered.assistantMessage = assistantMessage;

  const spokenMessage = extractJsonStringField(content, "spokenMessage");
  if (spokenMessage) recovered.spokenMessage = spokenMessage;

  const completeMatch = content.match(/"complete"\s*:\s*(true|false)\b/);
  if (completeMatch) {
    recovered.complete = completeMatch[1] === "true";
  }

  const nextQuestions = extractBalancedJsonValue(content, "nextQuestions", "[");
  if (Array.isArray(nextQuestions)) {
    recovered.nextQuestions = nextQuestions as AdaptiveTurnParsed["nextQuestions"];
  }

  const coverage = extractBalancedJsonValue(content, "coverage", "{");
  if (coverage && typeof coverage === "object" && !Array.isArray(coverage)) {
    recovered.coverage = coverage as AdaptiveTurnParsed["coverage"];
  }

  const suggestedFacts = extractBalancedJsonValue(content, "suggestedFacts", "[");
  if (Array.isArray(suggestedFacts)) {
    recovered.suggestedFacts = suggestedFacts as AdaptiveTurnParsed["suggestedFacts"];
  }

  const suggestedTimeline = extractBalancedJsonValue(content, "suggestedTimeline", "[");
  if (Array.isArray(suggestedTimeline)) {
    recovered.suggestedTimeline = suggestedTimeline as AdaptiveTurnParsed["suggestedTimeline"];
  }

  const evidenceRequests = extractBalancedJsonValue(content, "evidenceRequests", "[");
  if (Array.isArray(evidenceRequests)) {
    recovered.evidenceRequests = evidenceRequests as AdaptiveTurnParsed["evidenceRequests"];
  }

  return recovered;
}

/**
 * Returns true when `parsed` contains at least one meaningful structured field
 * from the adaptive intake schema (rather than an empty failed parse).
 */
export function hasUsableAdaptiveTurn(parsed: AdaptiveTurnParsed): boolean {
  return Boolean(
    parsed.assistantMessage?.trim() ||
      parsed.complete === true ||
      (Array.isArray(parsed.nextQuestions) && parsed.nextQuestions.length > 0) ||
      (Array.isArray(parsed.coverage?.answeredQuestionIds) &&
        parsed.coverage.answeredQuestionIds.length > 0),
  );
}

export function parseAdaptiveTurnJson(content: string): AdaptiveTurnParsed {
  try {
    const parsed = parseCompletionJson<AdaptiveTurnParsed>(content);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall through to partial recovery.
  }

  const trimmed = content.trim();
  if (!trimmed) {
    console.warn("Adaptive intake: model returned empty content");
    return {};
  }

  if (trimmed.includes("{")) {
    const recovered = recoverPartialAdaptiveJson(trimmed);
    if (hasUsableAdaptiveTurn(recovered)) {
      console.warn("Adaptive intake: recovered partial fields from malformed/truncated JSON", {
        length: trimmed.length,
        hasAssistantMessage: Boolean(recovered.assistantMessage),
        nextQuestionsCount: recovered.nextQuestions?.length ?? 0,
        answeredIdsCount: recovered.coverage?.answeredQuestionIds?.length ?? 0,
      });
      return recovered;
    }
  }

  // If the model ignored JSON formatting and replied directly in plain conversational prose
  // (e.g. a real sentence with punctuation), preserve it instead of discarding into a stub.
  if (
    !trimmed.includes("{") &&
    !trimmed.includes("```") &&
    trimmed.length >= 16 &&
    /[.?!]$/.test(trimmed)
  ) {
    console.warn("Adaptive intake: model returned plain conversational text instead of JSON", {
      length: trimmed.length,
    });
    return { assistantMessage: trimmed };
  }

  console.warn("Adaptive intake: could not parse model JSON", {
    length: trimmed.length,
  });
  return {};
}