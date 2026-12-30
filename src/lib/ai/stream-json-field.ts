/**
 * Incremental extractor for top-level JSON string fields (e.g. "assistantMessage")
 * from a streaming LLM completion. Emits decoded character deltas in real time as
 * tokens arrive, before the full JSON payload finishes generating.
 */

export type JsonStringFieldStreamCallbacks = {
  onDelta: (delta: string) => void;
  onComplete?: (fullValue: string) => void;
};

type ParserState =
  | "seeking_object"
  | "seeking_key"
  | "in_key"
  | "after_key"
  | "seeking_value"
  | "in_target_string"
  | "in_other_string"
  | "skipping_value"
  | "done";

export class StreamingJsonStringFieldExtractor {
  private readonly targetKey: string;
  private readonly callbacks: JsonStringFieldStreamCallbacks;

  private state: ParserState = "seeking_object";
  private depth = 0;
  private currentKey = "";
  private isTargetKey = false;
  private escaping = false;
  private unicodeRemaining = 0;
  private unicodeBuf = "";
  private valueBuffer = "";
  private completed = false;
  private skipStringActive = false;
  private skipEscape = false;

  constructor(targetKey: string, callbacks: JsonStringFieldStreamCallbacks) {
    this.targetKey = targetKey;
    this.callbacks = callbacks;
  }

  get value(): string {
    return this.valueBuffer;
  }

  get isComplete(): boolean {
    return this.completed;
  }

  push(chunk: string): void {
    if (!chunk || this.state === "done") return;

    let pendingDelta = "";
    const flushDelta = () => {
      if (pendingDelta) {
        this.valueBuffer += pendingDelta;
        this.callbacks.onDelta(pendingDelta);
        pendingDelta = "";
      }
    };

    for (let i = 0; i < chunk.length; i += 1) {
      const ch = chunk[i];

      if (this.state === "done") break;

      if (this.state === "seeking_object") {
        if (ch === "{") {
          this.depth = 1;
          this.state = "seeking_key";
        }
        continue;
      }

      if (this.state === "seeking_key") {
        if (ch === '"') {
          this.currentKey = "";
          this.escaping = false;
          this.state = "in_key";
        } else if (ch === "}") {
          this.state = "done";
        }
        continue;
      }

      if (this.state === "in_key") {
        if (this.escaping) {
          this.currentKey += this.decodeSimpleEscape(ch);
          this.escaping = false;
          continue;
        }
        if (ch === "\\") {
          this.escaping = true;
          continue;
        }
        if (ch === '"') {
          this.isTargetKey = this.currentKey === this.targetKey;
          this.state = "after_key";
          continue;
        }
        this.currentKey += ch;
        continue;
      }

      if (this.state === "after_key") {
        if (ch === ":") {
          this.state = "seeking_value";
        }
        continue;
      }

      if (this.state === "seeking_value") {
        if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") {
          continue;
        }
        if (ch === '"') {
          this.escaping = false;
          this.unicodeRemaining = 0;
          this.unicodeBuf = "";
          this.state = this.isTargetKey ? "in_target_string" : "in_other_string";
          continue;
        }
        if (ch === "{" || ch === "[") {
          this.depth += 1;
          this.skipStringActive = false;
          this.skipEscape = false;
          this.state = "skipping_value";
          continue;
        }
        if (this.isTargetKey) {
          // Target field had a non-string value (e.g. null); stop extracting.
          this.state = "done";
          continue;
        }
        this.skipStringActive = false;
        this.skipEscape = false;
        this.state = "skipping_value";
        if (ch === ",") {
          this.state = "seeking_key";
        } else if (ch === "}") {
          this.state = "done";
        }
        continue;
      }

      if (this.state === "in_target_string") {
        if (this.unicodeRemaining > 0) {
          this.unicodeBuf += ch;
          this.unicodeRemaining -= 1;
          if (this.unicodeRemaining === 0) {
            const codePoint = Number.parseInt(this.unicodeBuf, 16);
            if (Number.isFinite(codePoint)) {
              pendingDelta += String.fromCharCode(codePoint);
            }
            this.unicodeBuf = "";
          }
          continue;
        }
        if (this.escaping) {
          this.escaping = false;
          if (ch === "u") {
            this.unicodeRemaining = 4;
            this.unicodeBuf = "";
          } else {
            pendingDelta += this.decodeSimpleEscape(ch);
          }
          continue;
        }
        if (ch === "\\") {
          this.escaping = true;
          continue;
        }
        if (ch === '"') {
          flushDelta();
          this.completed = true;
          this.state = "done";
          this.callbacks.onComplete?.(this.valueBuffer);
          continue;
        }
        pendingDelta += ch;
        continue;
      }

      if (this.state === "in_other_string") {
        if (this.escaping) {
          this.escaping = false;
          continue;
        }
        if (ch === "\\") {
          this.escaping = true;
          continue;
        }
        if (ch === '"') {
          this.state = "skipping_value";
        }
        continue;
      }

      if (this.state === "skipping_value") {
        if (this.skipStringActive) {
          if (this.skipEscape) {
            this.skipEscape = false;
          } else if (ch === "\\") {
            this.skipEscape = true;
          } else if (ch === '"') {
            this.skipStringActive = false;
          }
          continue;
        }
        if (ch === '"') {
          this.skipStringActive = true;
          continue;
        }
        if (ch === "{" || ch === "[") {
          this.depth += 1;
          continue;
        }
        if (ch === "}" || ch === "]") {
          this.depth -= 1;
          if (this.depth <= 0) {
            this.state = "done";
          }
          continue;
        }
        if (this.depth === 1 && ch === ",") {
          this.state = "seeking_key";
        }
      }
    }

    flushDelta();
  }

  private decodeSimpleEscape(ch: string): string {
    switch (ch) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      case "b":
        return "\b";
      case "f":
        return "\f";
      case '"':
        return '"';
      case "\\":
        return "\\";
      case "/":
        return "/";
      default:
        return ch;
    }
  }
}
