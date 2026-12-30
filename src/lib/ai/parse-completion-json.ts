export function isCompletionJsonParseError(error: unknown): boolean {
  if (error instanceof SyntaxError) return true;
  return (
    error instanceof Error && error.message === "Model returned an empty response."
  );
}

function stripTrailingCommas(json: string): string {
  return json.replace(/,\s*([}\]])/g, "$1");
}

function tryJsonParse<T>(candidate: string): { ok: true; value: T } | { ok: false } {
  const trimmed = candidate.trim();
  if (!trimmed) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(trimmed) as T };
  } catch {
    // Try stripping trailing commas before } or ] (common LLM JSON glitch).
  }
  try {
    return { ok: true, value: JSON.parse(stripTrailingCommas(trimmed)) as T };
  } catch {
    return { ok: false };
  }
}

/**
 * Finds the first balanced JSON object `{ ... }` substring, ignoring braces inside strings.
 * Prevents trailing prose containing `{` or `}` from corrupting brace extraction.
 */
function extractFirstBalancedObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaping = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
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
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

export function parseCompletionJson<T>(raw: string): T {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Model returned an empty response.");
  }

  const direct = tryJsonParse<T>(trimmed);
  if (direct.ok) return direct.value;

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    const fenced = tryJsonParse<T>(fenceMatch[1]);
    if (fenced.ok) return fenced.value;
  }

  const balanced = extractFirstBalancedObject(trimmed);
  if (balanced) {
    const parsedBalanced = tryJsonParse<T>(balanced);
    if (parsedBalanced.ok) return parsedBalanced.value;
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = tryJsonParse<T>(trimmed.slice(firstBrace, lastBrace + 1));
    if (slice.ok) return slice.value;
  }

  return JSON.parse(trimmed) as T;
}
