"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getAuthCallbackUrl } from "@/lib/auth/site-url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, MailCheck, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { toast } from "sonner";
import { isValidOtpCode, normalizeOtpCode } from "@/lib/auth/otp";
import { sanitizeLoginRedirect } from "@/lib/auth/login-redirect";
import { prefetchDashboardHome } from "@/lib/workspace/dashboard-home-cache";

async function loadSupabaseBrowserClient() {
  const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
  return createSupabaseBrowserClient();
}

const subscribeNoop = () => () => {};
const getWindowSearch = () =>
  typeof window !== "undefined" ? window.location.search : "";
const getServerSearch = () => "";

export default function LoginPage() {
  const router = useRouter();
  const supabaseWarmedRef = useRef(false);
  const urlSearch = useSyncExternalStore(
    subscribeNoop,
    getWindowSearch,
    getServerSearch,
  );
  const searchParams = useMemo(
    () => new URLSearchParams(urlSearch),
    [urlSearch],
  );
  const initialEmail = searchParams.get("email") ?? "";
  const redirectTarget = sanitizeLoginRedirect(searchParams.get("redirect"));

  const [emailOverride, setEmailOverride] = useState<string | null>(null);
  const email = emailOverride ?? initialEmail;
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [magicLinkLoading, setMagicLinkLoading] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);

  const warmSupabaseClient = () => {
    if (supabaseWarmedRef.current) return;
    supabaseWarmedRef.current = true;
    void import("@/lib/supabase/client");
  };

  useEffect(() => {
    if (searchParams.get("error") === "config") {
      toast.error(
        "Authentication is not configured on the server. Add Supabase environment variables in Vercel (or .env.local for local dev).",
      );
      return;
    }
    if (searchParams.get("error") === "auth") {
      const message =
        searchParams.get("message") ??
        "Email confirmation failed. Check Supabase Site URL and try signing in, or sign up again.";
      toast.error(message);
    }
  }, [searchParams]);

  const navigateAfterSignIn = (accessToken: string) => {
    if (redirectTarget === "/dashboard") {
      prefetchDashboardHome(accessToken);
    }
    toast.success("Signed in successfully");
    router.push(redirectTarget);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const supabase = await loadSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
        setLoading(false);
        return;
      }

      if (!data.session) {
        toast.error("Please confirm your email before signing in.");
        setLoading(false);
        return;
      }

      navigateAfterSignIn(data.session.access_token);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign in");
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.error("Enter your email to receive a sign-in link and code.");
      return;
    }

    setMagicLinkLoading(true);

    try {
      const supabase = await loadSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: getAuthCallbackUrl(redirectTarget),
        },
      });

      setMagicLinkLoading(false);

      if (error) {
        toast.error(error.message);
        return;
      }

      setMagicLinkSent(true);
      setOtpCode("");
      toast.success("Check your email for a sign-in link or one-time code.");
    } catch (err) {
      setMagicLinkLoading(false);
      toast.error(
        err instanceof Error ? err.message : "Could not send sign-in link",
      );
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeOtpCode(otpCode);
    if (!isValidOtpCode(cleanCode)) {
      toast.error("Enter the 6- or 8-digit code from your sign-in email.");
      return;
    }

    setVerifyingCode(true);
    try {
      const supabase = await loadSupabaseBrowserClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleanCode,
        type: "email",
      });

      if (error) {
        toast.error(error.message);
        setVerifyingCode(false);
        return;
      }

      if (!data.session) {
        toast.error(
          "Could not establish a session. Please try signing in again.",
        );
        setVerifyingCode(false);
        return;
      }

      navigateAfterSignIn(data.session.access_token);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not verify code");
      setVerifyingCode(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-8 sm:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(29,95,204,0.045),transparent_72%)]"
      />
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-5 pt-7 pb-2 text-center sm:px-7 sm:pt-8">
          <div className="mx-auto mb-4 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-[21px] font-semibold tracking-[-0.025em] sm:text-[22px]">
            {magicLinkSent ? "Check your inbox" : "Sign in to Lawstack"}
          </CardTitle>
          <CardDescription className="text-[14px]">
            {magicLinkSent
              ? `Click the sign-in link sent to ${email.trim()}, or enter your one-time code below.`
              : "Enter your credentials to access your matters"}
          </CardDescription>
        </CardHeader>

        {magicLinkSent ? (
          <form onSubmit={handleVerifyOtp}>
            <CardContent className="space-y-4 px-5 py-5 sm:px-7">
              <div className="flex items-center gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-navy-950">
                <MailCheck className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">
                  Sent to <strong className="font-semibold">{email.trim()}</strong>
                </span>
              </div>
              <div className="space-y-2">
                <Label htmlFor="otp-code">One-time sign-in code</Label>
                <Input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="00000000"
                  value={otpCode}
                  onChange={(e) => setOtpCode(normalizeOtpCode(e.target.value))}
                  className="h-12 text-center font-mono text-lg font-semibold tracking-[0.2em] sm:tracking-[0.28em]"
                  autoFocus
                  required
                />
                <p className="text-[12px] text-ink-500">
                  Paste or type the 6- or 8-digit code from your Lawstack email.
                </p>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-3 rounded-b-3xl bg-transparent px-5 pt-1 pb-7 sm:px-7 sm:pb-8">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl font-semibold sm:h-10"
                disabled={verifyingCode || !isValidOtpCode(otpCode)}
              >
                {verifyingCode && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Verify code &amp; sign in
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl font-medium sm:h-10"
                disabled={magicLinkLoading}
                onClick={handleMagicLink}
              >
                {magicLinkLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Resend link &amp; code
              </Button>
              <button
                type="button"
                onClick={() => {
                  setMagicLinkSent(false);
                  setOtpCode("");
                }}
                className="inline-flex items-center justify-center gap-1.5 pt-1 text-[13px] font-medium text-ink-500 hover:text-navy-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Use password or different email
              </button>
            </CardFooter>
          </form>
        ) : (
          <form onSubmit={handleLogin} onFocus={warmSupabaseClient}>
            <CardContent className="space-y-4 px-5 py-5 sm:px-7">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="attorney@firm.com"
                  value={email}
                  onChange={(e) => setEmailOverride(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    href="/forgot-password"
                    className="text-[13px] font-medium text-brand-600 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-3.5 rounded-b-3xl bg-transparent px-5 pt-1 pb-7 sm:px-7 sm:pb-8">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl font-semibold sm:h-10"
                disabled={loading}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Sign in
              </Button>
              <p className="text-center text-[12px] font-medium text-ink-400">
                or
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl font-medium sm:h-10"
                disabled={magicLinkLoading}
                onClick={handleMagicLink}
              >
                {magicLinkLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Email me a sign-in link or code
              </Button>
              <p className="pt-1 text-center text-[13.5px] text-ink-500">
                Don&apos;t have an account?{" "}
                <Link
                  href="/signup"
                  className="font-semibold text-navy-950 hover:text-brand-600"
                >
                  Sign up
                </Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
