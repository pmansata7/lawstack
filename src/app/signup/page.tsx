"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { toast } from "sonner";
import { getAuthCallbackUrl } from "@/lib/auth/site-url";

const ORG_TYPES = [
  { value: "LAW_FIRM", label: "Law Firm" },
  { value: "IN_HOUSE", label: "In-House Legal" },
  { value: "COURT", label: "Court" },
];

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupContent />
    </Suspense>
  );
}

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const audienceParam = searchParams.get("type");
  const initialOrgType =
    audienceParam === "courts"
      ? "COURT"
      : audienceParam === "in-house"
        ? "IN_HOUSE"
        : "LAW_FIRM";

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    fullName: "",
    orgName: "",
    orgType: initialOrgType,
  });
  const [loading, setLoading] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = createSupabaseBrowserClient();

    // 1. Create auth user
    const { data, error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        emailRedirectTo: getAuthCallbackUrl("/dashboard"),
        data: {
          full_name: formData.fullName,
          org_name: formData.orgName,
          org_type: formData.orgType,
        },
      },
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    if (data.user?.identities?.length === 0) {
      toast.error(
        "An account with this email already exists. Please sign in instead.",
      );
      setLoading(false);
      return;
    }

    if (!data.user) {
      toast.error("Unable to create account. Please try again.");
      setLoading(false);
      return;
    }

    // Email confirmation enabled — org is created after the user confirms and signs in
    if (!data.session) {
      toast.success(
        "Check your email to confirm your account, then sign in to continue.",
      );
      router.push("/login");
      setLoading(false);
      return;
    }

    // 2. Create organization via API route (Bearer token — session cookies may not be set yet)
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          userId: data.user.id,
          email: formData.email,
          fullName: formData.fullName,
          orgName: formData.orgName,
          orgType: formData.orgType,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error ?? "Failed to create organization");
        setLoading(false);
        return;
      }
    } catch {
      toast.error("Failed to set up organization");
      setLoading(false);
      return;
    }

    toast.success("Account created successfully");
    router.push("/dashboard?welcome=1");
    router.refresh();
  };

  const selectedOrgLabel =
    ORG_TYPES.find((t) => t.value === formData.orgType)?.label ??
    "Select organization type";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper px-4 py-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,88,232,0.06),transparent_70%)] blur-2xl"
      />
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-7 pt-6 pb-1 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-[21px] font-semibold tracking-[-0.025em]">
            Create your account
          </CardTitle>
          <CardDescription className="text-[13.5px]">
            Open a workspace for your firm or court team
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSignup}>
          <CardContent className="space-y-3.5 px-7 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                placeholder="Jane Smith"
                value={formData.fullName}
                onChange={(e) =>
                  setFormData({ ...formData, fullName: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="orgName">Organization Name</Label>
              <Input
                id="orgName"
                placeholder="Smith & Associates"
                value={formData.orgName}
                onChange={(e) =>
                  setFormData({ ...formData, orgName: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="orgType">Organization Type</Label>
              <Select
                value={formData.orgType}
                onValueChange={(v: string | null) =>
                  setFormData({ ...formData, orgType: v ?? "LAW_FIRM" })
                }
              >
                <SelectTrigger id="orgType" className="h-10 w-full rounded-xl border-navy-950/10 bg-white">
                  <SelectValue placeholder="Select organization type">
                    {selectedOrgLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ORG_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="attorney@firm.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                required
                minLength={8}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3 rounded-b-3xl bg-transparent px-7 pt-1 pb-6">
            <Button
              type="submit"
              className="h-10 w-full rounded-xl font-semibold"
              disabled={loading}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create account
            </Button>
            <p className="text-center text-[13.5px] text-ink-500">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-navy-950 hover:text-brand-600"
              >
                Sign in
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
