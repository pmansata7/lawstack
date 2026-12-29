"use client";

import { Loader2 } from "lucide-react";
import type { IntakeTranscriptEntry } from "@/lib/client-intake/transcript";

export function PublicIntakeTranscript({
  entries,
  className = "",
  submitting = false,
}: {
  entries: IntakeTranscriptEntry[];
  className?: string;
  submitting?: boolean;
}) {
  if (entries.length === 0) return null;

  return (
    <div
      className={`max-h-[min(42vh,22rem)] space-y-3 overflow-y-auto rounded-xl border border-navy-950/12 bg-white p-4 ${className}`}
      aria-label="Intake conversation"
      aria-live="polite"
    >
      {entries.map((entry, index) => (
        <div
          key={`${entry.role}-${index}-${entry.text.slice(0, 24)}`}
          className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}
        >
          <div
            className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed sm:max-w-[85%] ${
              entry.role === "user"
                ? "bg-navy-950 text-white"
                : "bg-navy-950/[0.06] text-navy-950"
            }`}
          >
            {entry.text}
          </div>
        </div>
      ))}
      {submitting && (
        <div className="flex justify-start" aria-label="Assistant is thinking">
          <div className="flex items-center gap-2 rounded-2xl bg-navy-950/[0.06] px-3.5 py-2.5 text-sm text-ink-600">
            <Loader2 className="h-4 w-4 animate-spin text-navy-800" aria-hidden />
            <span>One moment…</span>
          </div>
        </div>
      )}
    </div>
  );
}