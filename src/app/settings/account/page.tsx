import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getWorkspaceOnboarding } from "@/lib/onboarding/workspace-onboarding";
import { onboardingComplete } from "@/lib/onboarding/state";
import { getUserGranolaStatus } from "@/lib/integrations/granola-user-key";
import {
  formatOrgTypeLabel,
} from "@/lib/workspace/product-guide";
import {
  formatAccessTierLabel,
  formatOrgRoleDisplay,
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

export const metadata: Metadata = {
  title: "My Account — Lawstack",
  description: "Manage your personal Lawstack account details and preferences.",
};

export default async function AccountSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [onboarding, granolaStatus] = await Promise.all([
    getWorkspaceOnboarding(session.id, session.orgId, {
      orgType: session.orgType,
      role: session.role,
      isSuperAdmin: session.isSuperAdmin,
    }),
    getUserGranolaStatus(session.id),
  ]);

  const isCompleted = onboardingComplete(onboarding.steps);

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

        <AccountPreferencesCard
          initialChecklistDismissed={Boolean(onboarding.progress.dismissedAt)}
          onboardingCompleted={isCompleted}
          granolaConfigured={granolaStatus.configured}
        />
      </div>
    </div>
  );
}
