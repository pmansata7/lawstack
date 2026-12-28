"use client";

import { useFirmIntakePublicUrl } from "@/components/client-intake/use-firm-intake-public-url";

export function IntakeFirmUrlLine() {
  const firmUrl = useFirmIntakePublicUrl();
  if (!firmUrl) return null;

  return (
    <p className="mt-3 text-xs text-muted-foreground">
      Public firm link:{" "}
      <span className="break-all font-mono text-ink-700">{firmUrl}</span>
    </p>
  );
}