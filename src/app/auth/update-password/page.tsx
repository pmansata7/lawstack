"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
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

export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={null}>
      <UpdatePasswordContent />
    </Suspense>
  );
}

function UpdatePasswordContent() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setHasSession(!!session);
      setCheckingSession(false);
      if (!session) {
        toast.error("Reset link expired or invalid. Request a new one.");
      }
    });
  }, []);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.updateUser({ password });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Password updated. You are signed in.");
    router.push("/dashboard");
    router.refresh();
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
        <Loader2 className="h-7 w-7 animate-spin text-ink-400" />
      </div>
    );
  }

  if (!hasSession) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-8 sm:py-12">
        <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
          <CardHeader className="px-5 pt-7 pb-2 text-center sm:px-7 sm:pt-8">
            <div className="mx-auto mb-4 flex justify-center">
              <Logo />
            </div>
            <CardTitle className="text-[21px] font-semibold tracking-[-0.025em] sm:text-[22px]">
              Link expired
            </CardTitle>
            <CardDescription className="text-[14px]">
              Request a new password reset link to continue.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-col gap-3.5 rounded-b-3xl bg-transparent px-5 pt-4 pb-7 sm:px-7 sm:pb-8">
            <Button asChild className="h-11 w-full rounded-xl font-semibold sm:h-10">
              <Link href="/forgot-password">Request reset link</Link>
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
        </Card>
      </div>
    );
  }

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
            Choose a new password
          </CardTitle>
          <CardDescription className="text-[14px]">
            Enter a new password for your account.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleUpdate}>
          <CardContent className="space-y-4 px-5 py-5 sm:px-7">
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <PasswordInput
                id="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                showLabel="Show new password"
                hideLabel="Hide new password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <PasswordInput
                id="confirmPassword"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                showLabel="Show confirm password"
                hideLabel="Hide confirm password"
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
              Update password
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
