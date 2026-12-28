"use client";

import { useEffect, useState } from "react";

let resolvedUrl: string | null | undefined;
let inflight: Promise<string | null> | undefined;

async function fetchFirmIntakePublicUrl(): Promise<string | null> {
  if (resolvedUrl !== undefined) {
    return resolvedUrl;
  }
  if (!inflight) {
    inflight = fetch("/api/settings/org-intake", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { publicUrl?: string | null } | null) => {
        const url =
          data && typeof data.publicUrl === "string" ? data.publicUrl : null;
        resolvedUrl = url;
        return url;
      })
      .catch(() => {
        resolvedUrl = null;
        return null;
      })
      .finally(() => {
        inflight = undefined;
      });
  }
  return inflight;
}

/** Resolved public firm intake URL from `GET /api/settings/org-intake` (deduped in-tab). */
export function useFirmIntakePublicUrl(): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(resolvedUrl);

  useEffect(() => {
    let cancelled = false;
    void fetchFirmIntakePublicUrl().then((value) => {
      if (!cancelled) setUrl(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return url;
}