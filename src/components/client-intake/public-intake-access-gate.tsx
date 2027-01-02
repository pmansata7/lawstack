"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { PublicIntakeChrome } from "@/components/client-intake/public-intake-chrome";
import type { IntakeMeta } from "@/components/client-intake/use-public-intake";
import {
  intakeAccessFetch,
  onIntakeAccessRequired,
  readIntakeAccessToken,
  startIntakeAccess,
  storeIntakeAccessToken,
} from "@/lib/client-intake/intake-access-client";
import { publicIntakeFetchErrorMessage } from "@/lib/client-intake/public-intake-fetch";

type GateState =
  | { status: "opening" }
  | { status: "locked"; emailMasked: string | null; codeSent: boolean };

type GateAction = "idle" | "sending" | "verifying";

const INPUT_CLASS =
  "h-12 w-full rounded-lg border border-navy-950/15 bg-paper/60 px-4 text-center font-mono text-xl font-semibold tabular-nums tracking-[0.35em] indent-[0.35em] text-navy-950 placeholder:text-ink-300 transition-[border-color,box-shadow,background-color] focus:border-navy-950/45 focus:bg-white focus:outline-none focus:ring-3 focus:ring-navy-950/10 aria-invalid:border-red-400 aria-invalid:bg-red-50/40 aria-invalid:focus:border-red-500 aria-invalid:focus:ring-red-500/15 disabled:opacity-60";
const PRIMARY_BUTTON_CLASS =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-navy-950 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-navy-900 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-navy-950/25 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Shown when an intake has been opened before but this tab has no access ticket.
 * The client enters a one-time code emailed to the address on file to reopen it.
 */
export function PublicIntakeAccessGate({
  token,
  onUnlocked,
}: {
  token: string;
  onUnlocked: (meta: IntakeMeta) => void;
}) {
  const [state, setState] = useState<GateState>({ status: "opening" });
  const [action, setAction] = useState<GateAction>("idle");
  const [error, setError] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);

  const openWithTicket = useCallback(async () => {
    setState({ status: "opening" });
    let res: Response | null = null;
    try {
      res = await intakeAccessFetch(token, `/api/public/intake/${token}`, { cache: "no-store" });
    } catch (err) {
      setError(publicIntakeFetchErrorMessage(err));
    }
    if (res?.ok) {
      const data = (await res.json().catch(() => ({}))) as { meta?: IntakeMeta };
      if (data.meta) {
        onUnlocked(data.meta);
        return;
      }
    } else if (res && res.status !== 401) {
      // A 401 means the intake is locked; other failures have their own message.
      setError(
        res.status === 404
          ? "This intake link may have expired or been revoked. Contact your attorney for a new link."
          : "We could not open your intake. Try again.",
      );
    }
    setState({ status: "locked", emailMasked: null, codeSent: false });
  }, [token, onUnlocked]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (readIntakeAccessToken(token)) {
        if (!cancelled) await openWithTicket();
        return;
      }
      const started = await startIntakeAccess(token);
      if (cancelled) return;
      if (started.accessToken) {
        await openWithTicket();
      } else {
        setState({
          status: "locked",
          emailMasked: started.emailMasked,
          codeSent: false,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, openWithTicket]);

  // Another request from this tab was refused: the intake is locked again.
  useEffect(
    () =>
      onIntakeAccessRequired(token, () => {
        setState((prev) =>
          prev.status === "locked"
            ? prev
            : { status: "locked", emailMasked: null, codeSent: false },
        );
        // The lock was noticed mid-request, so ask the server where the code would go.
        void startIntakeAccess(token).then((started) => {
          setState((prev) =>
            prev.status === "locked" && !prev.codeSent
              ? { ...prev, emailMasked: started.emailMasked }
              : prev,
          );
        });
      }),
    [token],
  );

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const requestCode = async () => {
    setAction("sending");
    setError(null);
    try {
      const res = await intakeAccessFetch(
        token,
        `/api/public/intake/${token}/access/code`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          cache: "no-store",
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailMasked?: string | null;
        resendAfterSec?: number;
        devCode?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "We could not email your code right now. Try again.");
        return;
      }
      setDevCode(typeof data.devCode === "string" ? data.devCode : null);
      setResendIn(
        Number.isFinite(data.resendAfterSec) && data.resendAfterSec ? data.resendAfterSec : 60,
      );
      setState((prev) => ({
        status: "locked",
        emailMasked: data.emailMasked ?? (prev.status === "locked" ? prev.emailMasked : null),
        codeSent: true,
      }));
    } catch (err) {
      setError(publicIntakeFetchErrorMessage(err));
    } finally {
      setAction("idle");
    }
  };

  const verifyCode = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Enter the 6-digit code.");
      return;
    }
    setAction("verifying");
    setError(null);
    try {
      const res = await intakeAccessFetch(
        token,
        `/api/public/intake/${token}/access/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: trimmed }),
          cache: "no-store",
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        accessToken?: string;
      };
      if (!res.ok || !data.accessToken) {
        setError(data.error ?? "We couldn't verify that code. Try again.");
        return;
      }
      storeIntakeAccessToken(token, data.accessToken);
      setCode("");
      await openWithTicket();
    } catch (err) {
      setError(publicIntakeFetchErrorMessage(err));
    } finally {
      setAction("idle");
    }
  };

  const emailTarget = state.status === "locked" ? state.emailMasked : null;
  const busy = action !== "idle";

  return (
    <PublicIntakeChrome firmName="Client intake">
      <div className="intake-matter-sheet mx-auto flex w-full max-w-md flex-col p-6 sm:p-8">
        {state.status === "opening" ? (
          <div className="flex flex-col items-center gap-4 py-10 text-center" aria-busy>
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" aria-hidden />
            <p className="text-sm font-medium text-ink-600">Opening your secure intake…</p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void (state.codeSent ? verifyCode() : requestCode());
            }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-950/[0.06] text-navy-950">
                <Lock className="h-5 w-5" aria-hidden />
              </span>
              <h1 className="heading-display text-balance text-[22px] leading-snug">
                Confirm it&apos;s you to open this intake
              </h1>
              <p className="text-pretty text-[14.5px] leading-relaxed text-ink-600">
                {state.codeSent ? (
                  <>
                    We emailed a 6-digit code
                    {emailTarget ? (
                      <>
                        {" "}
                        to <span className="font-medium text-navy-950">{emailTarget}</span>
                      </>
                    ) : null}
                    . Enter it below to continue.
                  </>
                ) : (
                  <>
                    This intake was opened earlier. To keep it private, we email a one-time code
                    {emailTarget ? (
                      <>
                        {" "}
                        to <span className="font-medium text-navy-950">{emailTarget}</span>
                      </>
                    ) : null}{" "}
                    before it can be reopened.
                  </>
                )}
              </p>
            </div>

            {state.codeSent ? (
              <div className="space-y-2">
                <label
                  htmlFor="intake-access-code"
                  className="block text-xs font-semibold text-navy-950"
                >
                  6-digit code
                </label>
                <input
                  id="intake-access-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="••••••"
                  value={code}
                  disabled={busy}
                  autoFocus
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "intake-access-error" : undefined}
                  onChange={(event) => {
                    setCode(event.target.value.replace(/[^\d]/g, "").slice(0, 6));
                    if (error) setError(null);
                  }}
                  className={INPUT_CLASS}
                />
                {error && (
                  <p
                    id="intake-access-error"
                    role="alert"
                    className="rounded-lg border border-red-200/80 bg-red-50/90 px-3.5 py-2 text-center text-[13px] font-medium text-red-700"
                  >
                    {error}
                  </p>
                )}
              </div>
            ) : error ? (
              <p
                id="intake-access-error"
                role="alert"
                className="rounded-lg border border-red-200/80 bg-red-50/90 px-3.5 py-2.5 text-center text-[13px] font-medium text-red-700"
              >
                {error}
              </p>
            ) : null}

            {state.codeSent && devCode && (
              <p className="rounded-lg border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 text-center text-xs text-amber-800">
                Email is not configured on this device, so the code is shown here:{" "}
                <span className="font-semibold tabular-nums">{devCode}</span>
              </p>
            )}

            <button type="submit" disabled={busy} className={PRIMARY_BUTTON_CLASS}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : state.codeSent ? (
                <>
                  Open my intake
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden />
                  Email me the code
                </>
              )}
            </button>

            {state.codeSent && (
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-ink-500">
                <span>Codes expire after 10 minutes.</span>
                <button
                  type="button"
                  disabled={resendIn > 0 || busy}
                  onClick={() => void requestCode()}
                  className="font-medium text-navy-950 underline decoration-navy-950/30 underline-offset-2 transition-colors hover:decoration-navy-950 disabled:cursor-not-allowed disabled:text-ink-500 disabled:no-underline"
                >
                  {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                </button>
              </div>
            )}

            <p className="border-t border-navy-950/[0.06] pt-4 text-center text-xs leading-relaxed text-ink-500">
              The code goes to the email address on file for this intake. If you can no longer access that
              inbox, contact your attorney for a new link.
            </p>
          </form>
        )}
      </div>
    </PublicIntakeChrome>
  );
}
