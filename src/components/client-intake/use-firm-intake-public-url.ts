"use client";

import { useEffect, useState } from "react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

let resolvedUrl: string | null | undefined;
let inflight: Promise<string | null> | undefined;

async function fetchFirmIntakePublicUrl(): Promise<string | null> {
  if (resolvedUrl !== undefined) {
    return resolvedUrl;
  }
  if (!inflight) {
    inflight = (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/settings/org-intake", {
          credentials: "same-origin",
          headers,
        });
        if (!res.ok) {
          return null;
        }
        const data = (await res.json()) as { publicUrl?: string | null };
        const url = typeof data.publicUrl === "string" ? data.publicUrl : null;
        resolvedUrl = url;
        return url;
      } catch {
        return null;
      } finally {
        inflight = undefined;
      }
    })();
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