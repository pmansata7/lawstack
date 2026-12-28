"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { onboardingComplete } from "@/lib/onboarding/state";
import type { OnboardingStepView } from "@/lib/onboarding/state";
import {
  formatOrgTypeLabel,
} from "@/lib/workspace/product-guide";
import {
  formatAccessTierLabel,
  formatOrgRoleDisplay,
  type AccessTier,
} from "@/lib/auth/roles";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScopeBadge } from "@/components/settings/scope-badge";
import { AccountPreferencesCard } from "@/components/settings/account-preferences-card";

type SessionSnapshot = {
  email: string;
  orgName: string;
  orgType: string;
  accessTier: AccessTier;
  role: string;
  isSuperAdmin: boolean;
};

export function AccountSettingsView({ session }: { session: SessionSnapshot }) {
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [checklistDismissed, setChecklistDismissed] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [granolaConfigured, setGranolaConfigured] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const [onboardingRes, granolaRes] = await Promise.all([
          fetch("/api/onboarding", { credentials: "same-origin", headers }),
          fetch("/api/settings/integrations/granola", {
            credentials: "same-origin",
            headers,
          }),
        ]);
        if (!onboardingRes.ok || !granolaRes.ok) {
          if (!cancelled) setLoadError(true);
          return;
        }
        const onboardingJson = (await onboardingRes.json()) as {
          progress?: { dismissedAt?: string | null };
          steps?: OnboardingStepView[];
        };
        const granolaJson = (await granolaRes.json()) as {
          configured?: boolean;
        };
        if (cancelled) return;
        setChecklistDismissed(Boolean(onboardingJson.progress?.dismissedAt));
        setOnboardingDone(
          onboardingComplete(onboardingJson.steps ?? []),
        );
        setGranolaConfigured(Boolean(granolaJson.configured));
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setPrefsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Your account</p>
          <ScopeBadge scope="user" detail={session.email} />
        </div>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
          My Account
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Personal account details, preferences, and security settings for{" "}
          <span className="font-medium text-navy-950">{session.email}</span>.
          Organization-wide settings live under{" "}
          <Link href="/settings" className="font-medium text-navy-950 underline">
            Organization
          </Link>
          .
        </p>
      </div>

      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Profile &amp; workspace access</CardTitle>
            <CardDescription>
              Your login identity, access tier, and role inside{" "}
              {session.orgName}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">Email</span>
              <span className="min-w-0 break-all text-right font-medium">
                {session.email}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">
                Organization
              </span>
              <Link
                href="/settings"
                className="min-w-0 break-words text-right font-medium text-navy-950 hover:underline"
              >
                {session.orgName} ({formatOrgTypeLabel(session.orgType)})
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">
                Access tier
              </span>
              <Badge variant="secondary">
                {formatAccessTierLabel(session.accessTier)}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">
                Organization role
              </span>
              <span className="font-medium">
                {formatOrgRoleDisplay(session.role, {
                  includeOwnerSuffix: true,
                })}
              </span>
            </div>
            {session.isSuperAdmin && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="shrink-0 text-muted-foreground">
                  Platform access
                </span>
                <Link
                  href={SUPER_ADMIN_PATH}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy-950 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-navy-900"
                >
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  Platform Super Admin
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {prefsLoading ? (
          <div
            className="flex items-center gap-2 rounded-2xl border border-navy-950/[0.06] bg-surface px-4 py-8 text-[14px] text-ink-600"
            aria-busy
          >
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading preferences…
          </div>
        ) : null}

        {loadError ? (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800">
            Could not load account preferences. Refresh the page or try again
            later.
          </p>
        ) : null}

        {!prefsLoading && !loadError ? (
          <AccountPreferencesCard
            initialChecklistDismissed={checklistDismissed}
            onboardingCompleted={onboardingDone}
            granolaConfigured={granolaConfigured}
          />
        ) : null}
      </div>
    </div>
  );
}