"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { formatAccessTierLabel } from "@/lib/auth/roles";
import type { PublicInvitationPreview } from "@/lib/auth/invitations";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";

interface AcceptInviteCardProps {
  token: string;
  invitation: PublicInvitationPreview | null;
  signedInEmail: string | null;
}

export function AcceptInviteCard({
  token,
  invitation,
  signedInEmail,
}: AcceptInviteCardProps) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!invitation) {
    return (
      <Card className="surface-card-lg w-full max-w-md border-0 p-0">
        <CardHeader className="px-6 pt-6 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <Logo />
          </div>
          <CardTitle className="text-xl">Invitation not found</CardTitle>
          <CardDescription>
            This invitation link is invalid or no longer exists. Ask your
            organization admin to send a fresh invite.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex justify-center gap-2 px-6 pb-6">
          <Button asChild variant="outline">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const isPending = invitation.status === "PENDING";
  const emailMatches =
    Boolean(signedInEmail) &&
    signedInEmail!.trim().toLowerCase() ===
      invitation.email.trim().toLowerCase();

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/invitations/${encodeURIComponent(token)}`, {
        method: "POST",
        credentials: "same-origin",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data.error === "string"
            ? data.error
            : "Could not accept invitation.";
        setError(message);
        toast.error(message);
        return;
      }

      toast.success(`Joined ${invitation.organizationName}`);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not accept invitation.";
      setError(message);
      toast.error(message);
    } finally {
      setAccepting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const signupHref = `/signup?invite=${encodeURIComponent(token)}`;
  const loginHref = `/login?redirect=${encodeURIComponent(`/invite/${token}`)}&email=${encodeURIComponent(invitation.email)}`;

  return (
    <Card className="surface-card-lg w-full max-w-md border-0 p-0">
      <CardHeader className="px-6 pt-6 pb-2 text-center">
        <div className="mx-auto mb-3 flex justify-center">
          <Logo />
        </div>
        <CardTitle className="text-[21px] font-semibold tracking-[-0.025em]">
          {isPending
            ? `Join ${invitation.organizationName}`
            : invitation.status === "ACCEPTED"
              ? "Invitation already accepted"
              : invitation.status === "REVOKED"
                ? "Invitation revoked"
                : "Invitation expired"}
        </CardTitle>
        <CardDescription className="text-[13.5px]">
          {isPending
            ? `${invitation.invitedByEmail} invited you to collaborate on Lawstack.`
            : invitation.status === "ACCEPTED"
              ? "This invitation has already been used."
              : "Ask an organization admin to resend your invitation."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 px-6 py-4">
        <div className="space-y-2.5 rounded-2xl bg-surface/80 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Organization</span>
            <span className="font-medium text-navy-950">
              {invitation.organizationName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Type</span>
            <span className="font-medium text-navy-950">
              {formatOrgTypeLabel(invitation.organizationType)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Access tier</span>
            <Badge variant="secondary">
              {formatAccessTierLabel(invitation.accessTier)} ·{" "}
              {invitation.roleLabel}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Invited email</span>
            <span className="break-all font-medium text-navy-950">
              {invitation.email}
            </span>
          </div>
        </div>

        {isPending && signedInEmail && !emailMatches && (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              You are signed in as{" "}
              <strong className="font-semibold">{signedInEmail}</strong>, but
              this invitation is for{" "}
              <strong className="font-semibold">{invitation.email}</strong>.
              Sign out to accept with the invited email address.
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}
      </CardContent>

      <CardFooter className="flex flex-col gap-2.5 px-6 pt-1 pb-6">
        {!isPending ? (
          <Button asChild className="h-10 w-full rounded-xl">
            <Link href={signedInEmail ? "/dashboard" : "/login"}>
              {signedInEmail ? "Open dashboard" : "Sign in"}
            </Link>
          </Button>
        ) : !signedInEmail ? (
          <>
            <Button asChild className="h-10 w-full rounded-xl font-semibold">
              <Link href={signupHref}>
                <UserPlus className="mr-2 h-4 w-4" />
                Create account &amp; join
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-10 w-full rounded-xl"
            >
              <Link href={loginHref}>Already have an account? Sign in</Link>
            </Button>
          </>
        ) : emailMatches ? (
          <Button
            type="button"
            className="h-10 w-full rounded-xl font-semibold"
            disabled={accepting}
            onClick={() => void handleAccept()}
          >
            {accepting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-2 h-4 w-4" />
            )}
            Accept invitation &amp; join {invitation.organizationName}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full rounded-xl"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            {signingOut ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="mr-2 h-4 w-4" />
            )}
            Sign out &amp; switch account
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
