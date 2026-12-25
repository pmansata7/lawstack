"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicIntakeFlow } from "@/components/client-intake/public-intake-flow";

type SessionResult =
  | { status: "ready"; token: string }
  | { status: "rate_limited" }
  | { status: "unavailable" }
  | { status: "error" };

const inflightBySlug = new Map<string, Promise<SessionResult>>();

function startOrResumeFirmSession(slug: string): Promise<SessionResult> {
  const key = slug.trim().toLowerCase();
  const existing = inflightBySlug.get(key);
  if (existing) return existing;

  const request = (async (): Promise<SessionResult> => {
    try {
      const res = await fetch(`/api/public/firm-intake/${encodeURIComponent(slug)}`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.status === 429) {
        return { status: "rate_limited" };
      }
      if (res.status === 404) {
        return { status: "unavailable" };
      }
      if (!res.ok) {
        return { status: "error" };
      }
      const data = (await res.json()) as { token?: unknown };
      if (typeof data.token !== "string" || !data.token) {
        return { status: "error" };
      }
      return { status: "ready", token: data.token };
    } catch {
      return { status: "error" };
    } finally {
      inflightBySlug.delete(key);
    }
  })();

  inflightBySlug.set(key, request);
  return request;
}

export function FirmIntakeSessionLoader({
  slug,
  firmName,
}: {
  slug: string;
  firmName: string;
}) {
  const [state, setState] = useState<{ status: "loading" } | SessionResult>({
    status: "loading",
  });

  const loadSession = useCallback(async () => {
    setState({ status: "loading" });
    const result = await startOrResumeFirmSession(slug);
    setState(result);
  }, [slug]);

  useEffect(() => {
    let active = true;
    void startOrResumeFirmSession(slug).then((result) => {
      if (active) setState(result);
    });
    return () => {
      active = false;
    };
  }, [slug]);

  if (state.status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-navy-800" />
      </div>
    );
  }

  if (state.status === "rate_limited") {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="font-heading text-2xl font-semibold text-navy-950">Please try again later</h1>
        <p className="mt-3 text-sm text-ink-600">
          Too many new intake sessions were started from your network. Wait a bit and refresh, or call{" "}
          {firmName} directly.
        </p>
      </div>
    );
  }

  if (state.status === "unavailable") {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="font-heading text-2xl font-semibold text-navy-950">Intake unavailable</h1>
        <p className="mt-3 text-sm text-ink-600">
          Public intake is currently unavailable. Please contact {firmName} directly.
        </p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="font-heading text-2xl font-semibold text-navy-950">
          Could not start intake
        </h1>
        <p className="mt-3 text-sm text-ink-600">
          Something went wrong while opening your intake session. Try again, or contact {firmName}{" "}
          directly.
        </p>
        <Button
          type="button"
          className="mt-6 bg-navy-950 hover:bg-navy-900"
          onClick={() => void loadSession()}
        >
          Try again
        </Button>
      </div>
    );
  }

  return <PublicIntakeFlow token={state.token} />;
}
