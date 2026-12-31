"use client";

import { useCallback, useState } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { PublicIntakeChrome } from "@/components/client-intake/public-intake-chrome";
import {
  PublicIntakeContactForm,
  type SaveContactResult,
} from "@/components/client-intake/public-intake-contact-form";
import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";
import { storeIntakeAccessToken } from "@/lib/client-intake/intake-access-client";
import { PublicIntakeIntroPanel } from "@/components/client-intake/public-intake-intro-panel";
import type { IntakeMeta } from "@/components/client-intake/use-public-intake";
import type { ClientIntakeContact } from "@/lib/client-intake/contact";

type SessionState =
  | { status: "contact"; startNew?: boolean }
  | { status: "ready"; token: string; meta: IntakeMeta | undefined }
  | { status: "rate_limited" }
  | { status: "unavailable" };

export function FirmIntakeSessionLoader({
  slug,
  firmName,
  intakeAvailable = true,
}: {
  slug: string;
  firmName: string;
  intakeAvailable?: boolean;
}) {
  const [state, setState] = useState<SessionState>({ status: "contact" });
  const [submitting, setSubmitting] = useState(false);

  const handleCreateSession = useCallback(
    async (contact: ClientIntakeContact): Promise<SaveContactResult> => {
      setSubmitting(true);
      try {
        const startNew = state.status === "contact" && Boolean(state.startNew);
        const res = await fetch(`/api/public/firm-intake/${encodeURIComponent(slug)}`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact,
            ...(startNew ? { startNew: true } : {}),
          }),
          cache: "no-store",
        });

        if (res.status === 429) {
          setState({ status: "rate_limited" });
          return {
            ok: false,
            error: "Too many new intake sessions were started recently. Please wait and try again.",
          };
        }
        if (res.status === 404) {
          setState({ status: "unavailable" });
          return {
            ok: false,
            error: "Public intake is currently unavailable.",
          };
        }

        const data = (await res.json().catch(() => ({}))) as {
          token?: unknown;
          meta?: IntakeMeta | null;
          emailSent?: boolean;
          accessToken?: string;
          error?: string;
          fieldErrors?: Partial<Record<"name" | "email" | "phone", string>>;
        };

        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? "Could not start your intake right now. Try again.",
            fieldErrors: data.fieldErrors,
          };
        }

        if (typeof data.token !== "string" || !data.token) {
          return {
            ok: false,
            error: "Could not start your intake right now. Try again.",
          };
        }

        if (data.emailSent) {
          toast.success(
            `We emailed your private intake link to ${contact.email} — you have 30 days to complete it.`,
          );
        }

        // The ticket keeps this tab signed in; a reopened tab is asked for the emailed code.
        storeIntakeAccessToken(data.token, data.accessToken);
        setState({
          status: "ready",
          token: data.token,
          meta: data.meta ?? undefined,
        });
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Could not reach the server. Check your connection and try again.",
        };
      } finally {
        setSubmitting(false);
      }
    },
    [slug, state],
  );

  const handleStartNewIntake = useCallback(async () => {
    try {
      await fetch(`/api/public/firm-intake/${encodeURIComponent(slug)}`, {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      // Fall back to resetting local view; POST with startNew: true will still create a fresh draft.
    }
    setState({ status: "contact", startNew: true });
  }, [slug]);

  if (!intakeAvailable || state.status === "unavailable") {
    return (
      <PublicIntakeChrome firmName={firmName}>
        <div className="intake-matter-sheet p-8 text-center sm:p-10">
          <div className="mx-auto h-1 w-10 rounded-full bg-gold-400" aria-hidden />
          <h1 className="heading-display mt-6 text-[22px]">Intake unavailable</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            Public intake is currently unavailable. Please contact {firmName} directly.
          </p>
        </div>
      </PublicIntakeChrome>
    );
  }

  if (state.status === "rate_limited") {
    return (
      <PublicIntakeChrome firmName={firmName}>
        <div className="intake-matter-sheet p-8 text-center sm:p-10">
          <div className="mx-auto h-1 w-10 rounded-full bg-gold-400" aria-hidden />
          <h1 className="heading-display mt-6 text-[22px]">Please try again later</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            Too many new intake sessions were started from your network. Wait a bit and refresh, or
            call {firmName} directly.
          </p>
        </div>
      </PublicIntakeChrome>
    );
  }

  if (state.status === "ready") {
    return (
      <PublicIntakeFlowLazy
        key={state.token}
        token={state.token}
        initialMeta={state.meta}
        firmSlug={slug}
        onStartNewIntake={handleStartNewIntake}
      />
    );
  }

  return (
    <PublicIntakeChrome
      firmName={firmName}
      aside={<PublicIntakeIntroPanel firmName={firmName} variant="dark" />}
    >
      <div className="mb-5 lg:hidden">
        <PublicIntakeIntroPanel firmName={firmName} collapsed variant="light" />
      </div>

      <div className="intake-matter-sheet flex min-h-[min(74dvh,42rem)] flex-col overflow-hidden">
        <div className="border-b border-navy-950/8 px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="heading-display break-words text-[20px] leading-[1.15] sm:text-[24px]">
                Tell us what happened
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-500">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" aria-hidden />
                  Shared with {firmName} only after you submit all details
                </span>
              </div>
            </div>
            <span
              className="shrink-0 rounded-full bg-navy-950/[0.06] px-2.5 py-1 text-xs font-semibold tabular-nums text-navy-950"
              aria-label="Intake progress 0 percent"
            >
              0%
            </span>
          </div>

          <div className="mt-3 h-1 overflow-hidden rounded-full bg-navy-950/10">
            <div className="h-full bg-navy-950 transition-[width] duration-300 ease-out" style={{ width: "0%" }} />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          <PublicIntakeContactForm
            firmName={firmName}
            publicLinkNotice
            saving={submitting}
            onSave={handleCreateSession}
          />
        </div>
      </div>
    </PublicIntakeChrome>
  );
}
