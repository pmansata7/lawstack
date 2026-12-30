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
import { Loader2, MailCheck, UserCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { toast } from "sonner";
import { getAuthCallbackUrl } from "@/lib/auth/site-url";
import { isValidOtpCode, normalizeOtpCode } from "@/lib/auth/otp";

async function loadSupabaseBrowserClient() {
  const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
  return createSupabaseBrowserClient();
}

const subscribeNoop = () => () => {};
const getWindowSearch = () =>
  typeof window !== "undefined" ? window.location.search : "";
const getServerSearch = () => "";

const ORG_TYPES = [
  { value: "LAW_FIRM", label: "Law Firm" },
  { value: "IN_HOUSE", label: "In-House Legal" },
  { value: "COURT", label: "Court" },
];

type InvitePreview = {
  organizationName: string;
  organizationType: string;
  email: string;
  roleLabel: string;
  status: string;
};

export default function SignupPage() {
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
  const inviteToken = searchParams.get("invite")?.trim() || null;
  const audienceParam = searchParams.get("type");
  const defaultOrgType =
    audienceParam === "courts"
      ? "COURT"
      : audienceParam === "in-house"
        ? "IN_HOUSE"
        : "LAW_FIRM";

  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(
    null,
  );
  const [inviteLoadError, setInviteLoadError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    fullName: "",
    orgName: "",
    orgType: null as string | null,
  });
  const selectedOrgType = formData.orgType ?? defaultOrgType;
  const [loading, setLoading] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);

  const warmSupabaseClient = () => {
    if (supabaseWarmedRef.current) return;
    supabaseWarmedRef.current = true;
    void import("@/lib/supabase/client");
  };

  useEffect(() => {
    if (!inviteToken) return;
    let active = true;
    void (async () => {
      try {
        const res = await fetch(
          `/api/invitations/${encodeURIComponent(inviteToken)}`,
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data.invitation) {
          setInviteLoadError(
            data.error ?? "This invitation link is invalid or expired.",
          );
          return;
        }
        const inv = data.invitation as InvitePreview;
        if (inv.status !== "PENDING") {
          setInviteLoadError(
            "This invitation is no longer active. Ask your organization admin for a new invite.",
          );
          return;
        }
        setInvitePreview(inv);
        setFormData((prev) => ({
          ...prev,
          email: inv.email,
          orgName: inv.organizationName,
          orgType: inv.organizationType,
        }));
      } catch {
        if (active) {
          setInviteLoadError("Could not load invitation details.");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [inviteToken]);

  const isInviteFlow = Boolean(inviteToken && invitePreview);

  const provisionWorkspace = async (userId: string, accessToken: string) => {
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        userId,
        email: formData.email.trim(),
        fullName: formData.fullName,
        orgName: isInviteFlow ? undefined : formData.orgName,
        orgType: selectedOrgType,
        inviteToken: isInviteFlow ? inviteToken : undefined,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error ?? "Failed to create organization");
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const supabase = await loadSupabaseBrowserClient();

    // 1. Create auth user
    const { data, error } = await supabase.auth.signUp({
      email: formData.email.trim(),
      password: formData.password,
      options: {
        emailRedirectTo: getAuthCallbackUrl("/dashboard"),
        data: {
          full_name: formData.fullName,
          ...(isInviteFlow
            ? { invite_token: inviteToken }
            : {
                org_name: formData.orgName,
                org_type: selectedOrgType,
              }),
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

    // Email confirmation enabled — let the user either click the email link or enter the OTP code here
    if (!data.session) {
      setAwaitingVerification(true);
      setOtpCode("");
      toast.success(
        "Check your email to confirm your account, or enter the verification code below.",
      );
      setLoading(false);
      return;
    }

    // 2. Create organization or join invited org via API route
    try {
      await provisionWorkspace(data.user.id, data.session.access_token);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to set up organization",
      );
      setLoading(false);
      return;
    }

    toast.success(
      isInviteFlow
        ? `Joined ${invitePreview?.organizationName ?? "workspace"}`
        : "Account created successfully",
    );
    router.push(isInviteFlow ? "/dashboard" : "/dashboard?welcome=1");
  };

  const handleVerifySignupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeOtpCode(otpCode);
    if (!isValidOtpCode(cleanCode)) {
      toast.error("Enter the 6- or 8-digit verification code from your email.");
      return;
    }

    setVerifyingCode(true);
    const supabase = await loadSupabaseBrowserClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email: formData.email.trim(),
      token: cleanCode,
      type: "signup",
    });

    if (error) {
      toast.error(error.message);
      setVerifyingCode(false);
      return;
    }

    if (data.user && data.session) {
      try {
        await provisionWorkspace(data.user.id, data.session.access_token);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to set up organization",
        );
        setVerifyingCode(false);
        return;
      }
    }

    toast.success("Email verified — workspace ready!");
    router.push("/dashboard?welcome=1");
  };

  const handleResendSignup = async () => {
    setResendingCode(true);
    const supabase = await loadSupabaseBrowserClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: formData.email.trim(),
      options: {
        emailRedirectTo: getAuthCallbackUrl("/dashboard"),
      },
    });
    setResendingCode(false);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Confirmation email resent.");
  };

  const selectedOrgLabel =
    ORG_TYPES.find((t) => t.value === selectedOrgType)?.label ??
    "Select organization type";

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-6 sm:py-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(29,95,204,0.045),transparent_72%)]"
      />
      <Card className="surface-card-lg relative w-full max-w-md border-0 p-0">
        <CardHeader className="px-5 pt-6 pb-1 text-center sm:px-7">
          <div className="mx-auto mb-3 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-[21px] font-semibold tracking-[-0.025em]">
            {awaitingVerification
              ? "Verify your email"
              : isInviteFlow
                ? `Join ${invitePreview?.organizationName}`
                : "Create your account"}
          </CardTitle>
          <CardDescription className="text-[13.5px]">
            {awaitingVerification
              ? "Click the confirmation link in your email, or enter the verification code below."
              : isInviteFlow
                ? `Set your password to join as ${invitePreview?.roleLabel}.`
                : "Open a workspace for your firm or court team"}
          </CardDescription>
        </CardHeader>

        {awaitingVerification ? (
          <form onSubmit={handleVerifySignupCode}>
            <CardContent className="space-y-4 px-5 py-5 sm:px-7">
              <div className="flex items-center gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-navy-950">
                <MailCheck className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">
                  Sent to <strong className="font-semibold">{formData.email.trim()}</strong>
                </span>
              </div>
              <div className="space-y-2">
                <Label htmlFor="signup-otp-code">Verification code</Label>
                <Input
                  id="signup-otp-code"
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
            <CardFooter className="flex flex-col gap-3 rounded-b-3xl bg-transparent px-5 pt-1 pb-6 sm:px-7">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl font-semibold sm:h-10"
                disabled={verifyingCode || !isValidOtpCode(otpCode)}
              >
                {verifyingCode && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Verify &amp; open workspace
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl font-medium sm:h-10"
                disabled={resendingCode}
                onClick={handleResendSignup}
              >
                {resendingCode && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Resend confirmation email
              </Button>
              <p className="text-center text-[13.5px] text-ink-500">
                Already confirmed?{" "}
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
          <form onSubmit={handleSignup} onFocus={warmSupabaseClient}>
            <CardContent className="space-y-3.5 px-5 py-4 sm:px-7">
              {inviteLoadError && (
                <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive">
                  {inviteLoadError}
                </div>
              )}
              {isInviteFlow && invitePreview && (
                <div className="flex items-start gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[12.5px] text-navy-950">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  <span>
                    Invited to{" "}
                    <strong className="font-semibold">
                      {invitePreview.organizationName}
                    </strong>{" "}
                    as{" "}
                    <strong className="font-semibold">
                      {invitePreview.roleLabel}
                    </strong>
                    .
                  </span>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  autoComplete="name"
                  placeholder="Jane Smith"
                  value={formData.fullName}
                  onChange={(e) =>
                    setFormData({ ...formData, fullName: e.target.value })
                  }
                  required
                />
              </div>
              {!isInviteFlow && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="orgName">Organization Name</Label>
                    <Input
                      id="orgName"
                      autoComplete="organization"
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
                      value={selectedOrgType}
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
                </>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="attorney@firm.com"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  readOnly={isInviteFlow}
                  className={isInviteFlow ? "bg-muted text-muted-foreground" : undefined}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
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
            <CardFooter className="flex flex-col gap-3 rounded-b-3xl bg-transparent px-5 pt-1 pb-6 sm:px-7">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl font-semibold sm:h-10"
                disabled={loading}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isInviteFlow ? "Create account & join" : "Create account"}
              </Button>
              <p className="text-center text-[13.5px] text-ink-500">
                Already have an account?{" "}
                <Link
                  href={
                    isInviteFlow && inviteToken
                      ? `/login?redirect=${encodeURIComponent(`/invite/${inviteToken}`)}&email=${encodeURIComponent(formData.email)}`
                      : "/login"
                  }
                  className="font-semibold text-navy-950 hover:text-brand-600"
                >
                  Sign in
                </Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
