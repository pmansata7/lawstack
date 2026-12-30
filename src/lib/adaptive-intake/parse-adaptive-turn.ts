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

const SALVAGEABLE_KEYS = new Set([
  "assistantMessage",
  "spokenMessage",
  "spokenVariant",
  "complete",
  "nextQuestions",
  "coverage",
  "suggestedFacts",
  "suggestedTimeline",
  "evidenceRequests",
]);

function skipWhitespace(src: string, index: number): number {
  let i = index;
  while (i < src.length && /\s/.test(src[i]!)) i += 1;
  return i;
}

function scanJsonStringEnd(src: string, startQuote: number): number {
  let escaping = false;
  for (let i = startQuote + 1; i < src.length; i += 1) {
    const ch = src[i]!;
    if (escaping) {
      escaping = false;
      continue;
    }
    if (ch === "\\") {
      escaping = true;
      continue;
    }
    if (ch === '"') {
      return i;
    }
  }
  return -1;
}

function scanBalancedCompoundEnd(src: string, startIndex: number): number {
  let depth = 0;
  let inString = false;
  let escaping = false;
  for (let i = startIndex; i < src.length; i += 1) {
    const ch = src[i]!;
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
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth += 1;
    } else if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Recovers complete top-level fields from a truncated or partially malformed
 * JSON object so an early truncation in `suggestedFacts`/`suggestedTimeline`
 * never discards `assistantMessage`, `complete`, `nextQuestions`, or `coverage`.
 */
function salvagePartialAdaptiveTurnJson(raw: string): AdaptiveTurnParsed {
  const firstBrace = raw.indexOf("{");
  if (firstBrace === -1) return {};

  const out: Record<string, unknown> = {};
  let i = firstBrace + 1;

  while (i < raw.length) {
    i = skipWhitespace(raw, i);
    if (i >= raw.length || raw[i] === "}") break;
    if (raw[i] === ",") {
      i += 1;
      continue;
    }
    if (raw[i] !== '"') break;

    const keyEnd = scanJsonStringEnd(raw, i);
    if (keyEnd === -1) break;

    let key: string;
    try {
      key = JSON.parse(raw.slice(i, keyEnd + 1)) as string;
    } catch {
      break;
    }

    i = skipWhitespace(raw, keyEnd + 1);
    if (raw[i] !== ":") break;
    i = skipWhitespace(raw, i + 1);
    if (i >= raw.length) break;

    const ch = raw[i]!;
    if (ch === '"') {
      const strEnd = scanJsonStringEnd(raw, i);
      if (strEnd === -1) break;
      if (SALVAGEABLE_KEYS.has(key)) {
        try {
          out[key] = JSON.parse(raw.slice(i, strEnd + 1));
        } catch {
          // Skip malformed string value
        }
      }
      i = strEnd + 1;
      continue;
    }

    if (ch === "{" || ch === "[") {
      const end = scanBalancedCompoundEnd(raw, i);
      if (end === -1) break;
      if (SALVAGEABLE_KEYS.has(key)) {
        try {
          out[key] = JSON.parse(raw.slice(i, end + 1));
        } catch {
          // Skip malformed nested object/array
        }
      }
      i = end + 1;
      continue;
    }

    // Primitive value (boolean, null, number)
    let end = i;
    while (end < raw.length && !/[\s,}]/.test(raw[end]!)) {
      end += 1;
    }
    if (SALVAGEABLE_KEYS.has(key)) {
      try {
        out[key] = JSON.parse(raw.slice(i, end));
      } catch {
        // Ignore unparseable primitive
      }
    }
    i = end;
  }

  // Last-resort salvage for `assistantMessage` if it appeared after a broken field
  // or was still streaming cleanly before truncation.
  if (typeof out.assistantMessage !== "string" || !out.assistantMessage.trim()) {
    const extractor = new StreamingJsonStringFieldExtractor("assistantMessage", {
      onDelta: () => {},
    });
    extractor.push(raw);
    if (extractor.isComplete && extractor.value.trim()) {
      out.assistantMessage = extractor.value;
    }
  }

  return out as AdaptiveTurnParsed;
}

export function hasUsableAdaptiveTurn(parsed: AdaptiveTurnParsed): boolean {
  if (typeof parsed.assistantMessage === "string" && parsed.assistantMessage.trim()) {
    return true;
  }
  if (typeof parsed.complete === "boolean") {
    return true;
  }
  if (Array.isArray(parsed.nextQuestions) && parsed.nextQuestions.length > 0) {
    return true;
  }
  if (
    Array.isArray(parsed.coverage?.answeredQuestionIds) &&
    parsed.coverage.answeredQuestionIds.length > 0
  ) {
    return true;
  }
  if (Array.isArray(parsed.suggestedFacts) && parsed.suggestedFacts.length > 0) {
    return true;
  }
  if (Array.isArray(parsed.suggestedTimeline) && parsed.suggestedTimeline.length > 0) {
    return true;
  }
  if (Array.isArray(parsed.evidenceRequests) && parsed.evidenceRequests.length > 0) {
    return true;
  }
  return false;
}

export function parseAdaptiveTurnJson(content: string): AdaptiveTurnParsed {
  try {
    return parseCompletionJson<AdaptiveTurnParsed>(content);
  } catch {
    const salvaged = salvagePartialAdaptiveTurnJson(content);
    if (hasUsableAdaptiveTurn(salvaged)) {
      console.warn("Adaptive intake: salvaged partial fields from malformed/truncated model JSON");
      return salvaged;
    }
    console.warn("Adaptive intake: could not parse model JSON");
    return {};
  }
}