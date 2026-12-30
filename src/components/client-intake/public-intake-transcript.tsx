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
        className={`flex items-center gap-2.5 rounded-2xl bg-surface px-4 py-3.5 text-sm text-ink-600 ring-1 ring-navy-950/[0.08] sm:px-5 ${className}`}
        aria-live="polite"
        aria-label="Saving your answer"
      >
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-600" aria-hidden />
        <span className="font-medium">Saving your answer…</span>
      </div>
    );
  }

  return (
    <section
      className={`max-h-[min(42vh,22rem)] overflow-y-auto rounded-2xl bg-paper ring-1 ring-navy-950/[0.08] ${className}`}
      aria-label="What you have shared so far"
      aria-live="polite"
    >
      <div className="border-b border-navy-950/[0.06] bg-white/60 px-4 py-3 sm:px-5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500">
          Your intake so far
        </h2>
      </div>
      <ol className="space-y-0 px-3 py-2 sm:px-4">
        {visible.map((entry, index) => (
          <li
            key={`${entry.role}-${index}-${entry.text.slice(0, 24)}`}
            className={`border-l-2 py-3 pl-3.5 pr-1 sm:pl-4 ${
              entry.role === "user" ? "border-brand-600" : "border-navy-950/25"
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-500">
              {entry.role === "user" ? "You" : "From your legal team"}
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-navy-950">
              {entry.text}
            </p>
          </li>
        ))}
        {submitting && (
          <li className="border-l-2 border-navy-950/25 py-3 pl-3.5" aria-label="Processing your answer">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-500">
              From your legal team
            </p>
            <div className="mt-1.5 flex items-center gap-2 text-sm text-ink-600">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden />
              <span>One moment…</span>
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}