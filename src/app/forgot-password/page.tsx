"use client";

import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/auth/site-url";
import { isValidOtpCode, normalizeOtpCode } from "@/lib/auth/otp";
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
import { Loader2, MailCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordContent />
    </Suspense>
  );
}

function ForgotPasswordContent() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [sent, setSent] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getAuthCallbackUrl("/auth/update-password"),
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setSent(true);
    setOtpCode("");
    toast.success("Check your email for a password reset link or code.");
  };

  const handleVerifyResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeOtpCode(otpCode);
    if (!isValidOtpCode(cleanCode)) {
      toast.error("Enter the 6- or 8-digit reset code from your email.");
      return;
    }

    setVerifyingCode(true);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: cleanCode,
      type: "recovery",
    });

    if (error) {
      toast.error(error.message);
      setVerifyingCode(false);
      return;
    }

    toast.success("Code verified. Choose a new password.");
    router.push("/auth/update-password");
    router.refresh();
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-8 sm:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,88,232,0.06),transparent_70%)] blur-2xl"
      />
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-5 pt-7 pb-2 text-center sm:px-7 sm:pt-8">
          <div className="mx-auto mb-4 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-[21px] font-semibold tracking-[-0.025em] sm:text-[22px]">
            {sent ? "Check your inbox" : "Reset password"}
          </CardTitle>
          <CardDescription className="text-[14px]">
            {sent
              ? "Click the reset link in your email, or enter the one-time reset code below."
              : "Enter your email and we will send you a link and code to choose a new password."}
          </CardDescription>
        </CardHeader>
        {!sent ? (
          <form onSubmit={handleReset}>
            <CardContent className="space-y-4 px-5 py-5 sm:px-7">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="attorney@firm.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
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
                Send reset link
              </Button>
              <p className="pt-1 text-center text-[13.5px] text-ink-500">
                Remember your password?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-navy-950 hover:text-brand-600"
                >
                  Sign in
                </Link>
              </p>
            </CardFooter>
          </form>
        ) : (
          <form onSubmit={handleVerifyResetCode}>
            <CardContent className="space-y-4 px-5 py-5 sm:px-7">
              <div className="flex items-center gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-navy-950">
                <MailCheck className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">
                  Sent to <strong className="font-semibold">{email.trim()}</strong>
                </span>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reset-otp-code">Password reset code</Label>
                <Input
                  id="reset-otp-code"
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
                Verify code &amp; reset password
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl sm:h-10"
                onClick={() => {
                  setSent(false);
                  setOtpCode("");
                }}
              >
                Send another link
              </Button>
              <p className="pt-1 text-center text-[13.5px] text-ink-500">
                <Link
                  href="/login"
                  className="font-semibold text-navy-950 hover:text-brand-600"
                >
                  Back to sign in
                </Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
