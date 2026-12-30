"use client";

import { Loader2 } from "lucide-react";
import {
  type IntakeTranscriptEntry,
  visibleTranscriptEntries,
} from "@/lib/client-intake/transcript";

export function PublicIntakeTranscript({
  entries,
  className = "",
  submitting = false,
}: {
  entries: IntakeTranscriptEntry[];
  className?: string;
  submitting?: boolean;
}) {
  const visible = visibleTranscriptEntries(entries);
  if (visible.length === 0 && !submitting) return null;

  if (visible.length === 0 && submitting) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border border-navy-950/12 bg-navy-950/[0.02] px-4 py-3 text-sm text-ink-600 sm:px-5 ${className}`}
        aria-live="polite"
        aria-label="Saving your answer"
      >
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-navy-800" aria-hidden />
        <span>Saving your answer…</span>
      </div>
    );
  }

  return (
    <section
      className={`max-h-[min(42vh,22rem)] overflow-y-auto rounded-xl border border-navy-950/12 bg-navy-950/[0.02] ${className}`}
      aria-label="What you have shared so far"
      aria-live="polite"
    >
      <div className="border-b border-navy-950/10 px-4 py-3 sm:px-5">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-600">
          Your intake so far
        </h2>
      </div>
      <ol className="divide-y divide-navy-950/10 px-4 py-1 sm:px-5">
        {visible.map((entry, index) => (
          <li
            key={`${entry.role}-${index}-${entry.text.slice(0, 24)}`}
            className="py-3.5 first:pt-3 last:pb-4"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">
              {entry.role === "user" ? "You" : "From your legal team"}
            </p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-navy-950 whitespace-pre-wrap">
              {entry.text}
            </p>
          </li>
        ))}
        {submitting && (
          <li className="py-3.5" aria-label="Processing your answer">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">
              From your legal team
            </p>
            <div className="mt-1.5 flex items-center gap-2 text-sm text-ink-600">
              <Loader2 className="h-4 w-4 animate-spin text-navy-800" aria-hidden />
              <span>One moment…</span>
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}