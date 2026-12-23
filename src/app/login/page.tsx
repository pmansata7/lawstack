"use client";

import { useState, Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [magicLinkLoading, setMagicLinkLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);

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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    if (data.user && data.session) {
      try {
        await fetch("/api/auth/signup", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({
            userId: data.user.id,
            email: data.user.email ?? email,
            orgName: data.user.user_metadata?.org_name,
            orgType: data.user.user_metadata?.org_type,
          }),
        });
      } catch {
        // Org may already exist; dashboard will still load if provision succeeded earlier
      }
    }

    toast.success("Signed in successfully");
    router.push(searchParams.get("redirect") ?? "/dashboard");
    router.refresh();
  };

  const handleMagicLink = async () => {
    if (!email) {
      toast.error("Enter your email to receive a sign-in link.");
      return;
    }

    setMagicLinkLoading(true);

    const redirect = searchParams.get("redirect") ?? "/dashboard";
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: getAuthCallbackUrl(redirect),
      },
    });

    setMagicLinkLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setMagicLinkSent(true);
    toast.success("Check your email for a sign-in link.");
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
            Sign in to Lawstack
          </CardTitle>
          <CardDescription className="text-[14px]">
            Enter your credentials to access your matters
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleLogin}>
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
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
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
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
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
              Sign in
            </Button>
            <p className="text-center text-[12px] font-medium text-ink-400">
              or
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full rounded-xl font-medium"
              disabled={magicLinkLoading || magicLinkSent}
              onClick={handleMagicLink}
            >
              {magicLinkLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {magicLinkSent ? "Sign-in link sent" : "Email me a sign-in link"}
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
      </Card>
    </div>
  );
}
