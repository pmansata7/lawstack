"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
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
import { Loader2 } from "lucide-react";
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
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: getAuthCallbackUrl("/auth/update-password"),
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setSent(true);
    toast.success("Check your email for a password reset link.");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,88,232,0.06),transparent_70%)] blur-2xl"
      />
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-7 pt-8 pb-2 text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-[22px] font-semibold tracking-[-0.025em]">
            Reset password
          </CardTitle>
          <CardDescription className="text-[14px]">
            {sent
              ? "If an account exists for that email, we sent a reset link."
              : "Enter your email and we will send you a link to choose a new password."}
          </CardDescription>
        </CardHeader>
        {!sent ? (
          <form onSubmit={handleReset}>
            <CardContent className="space-y-4 px-7 py-5">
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
            <CardFooter className="flex flex-col gap-3.5 rounded-b-3xl bg-transparent px-7 pt-1 pb-8">
              <Button
                type="submit"
                className="h-10 w-full rounded-xl font-semibold"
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
          <CardFooter className="flex flex-col gap-3.5 rounded-b-3xl bg-transparent px-7 pt-4 pb-8">
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full rounded-xl"
              onClick={() => setSent(false)}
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
        )}
      </Card>
    </div>
  );
}
