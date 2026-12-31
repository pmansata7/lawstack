"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Loader2, MailCheck, ArrowLeft } from "lucide-react";
import { isValidOtpCode, normalizeOtpCode } from "@/lib/auth/otp";

export type LoginMagicLinkStepProps = {
  email: string;
  otpCode: string;
  onOtpCodeChange: (value: string) => void;
  verifyingCode: boolean;
  magicLinkLoading: boolean;
  onSubmitVerify: (e: React.FormEvent) => void;
  onResendMagicLink: () => void;
  onBackToPassword: () => void;
};

export function LoginMagicLinkStep({
  email,
  otpCode,
  onOtpCodeChange,
  verifyingCode,
  magicLinkLoading,
  onSubmitVerify,
  onResendMagicLink,
  onBackToPassword,
}: LoginMagicLinkStepProps) {
  return (
    <form onSubmit={onSubmitVerify}>
      <CardContent className="space-y-4 px-5 py-5 sm:px-7">
        <div className="flex items-center gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-navy-950">
          <MailCheck className="h-4 w-4 shrink-0 text-brand-600" />
          <span className="truncate">
            Sent to{" "}
            <strong className="font-semibold">{email.trim()}</strong>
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
            onChange={(e) => onOtpCodeChange(normalizeOtpCode(e.target.value))}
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
          {verifyingCode && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Verify code &amp; sign in
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-xl font-medium sm:h-10"
          disabled={magicLinkLoading}
          onClick={onResendMagicLink}
        >
          {magicLinkLoading && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          Resend link &amp; code
        </Button>
        <button
          type="button"
          onClick={onBackToPassword}
          className="inline-flex items-center justify-center gap-1.5 pt-1 text-[13px] font-medium text-ink-500 hover:text-navy-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Use password or different email
        </button>
      </CardFooter>
    </form>
  );
}