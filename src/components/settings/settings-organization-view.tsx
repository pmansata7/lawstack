"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { OrgDetailsSettings } from "@/components/settings/org-details-settings";
import {
  OrgPublicIntakeSettings,
  type OrgIntakeSettings,
} from "@/components/settings/org-public-intake-settings";
import { ScopeBadge } from "@/components/settings/scope-badge";
import type { OrganizationTypeValue } from "@/lib/settings/organization-details";

type OrganizationPayload = {
  name: string;
  type: OrganizationTypeValue;
  website: string | null;
  memberCount: number;
};

export function SettingsOrganizationView({
  canEdit,
  fallbackOrgName,
}: {
  canEdit: boolean;
  fallbackOrgName: string;
}) {
  const [org, setOrg] = useState<OrganizationPayload | null>(null);
  const [intake, setIntake] = useState<OrgIntakeSettings | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/settings/organization", {
          credentials: "same-origin",
          headers,
        });
        if (!res.ok) {
          if (!cancelled) setLoadError(true);
          return;
        }
        const data = (await res.json()) as {
          organization?: OrganizationPayload;
          intake?: OrgIntakeSettings;
        };
        if (!cancelled && data.organization) {
          setOrg(data.organization);
          setIntake(data.intake ?? null);
        } else if (!cancelled) {
          setLoadError(true);
        }
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const displayName = org?.name ?? fallbackOrgName;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Organization</p>
          <ScopeBadge scope="organization" detail={displayName} />
        </div>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
          General &amp; Intake URL
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Shared across all members and matters in{" "}
          <span className="font-medium text-navy-950">{displayName}</span>.
          Personal settings and Granola keys live under{" "}
          <Link
            href="/settings/account"
            className="font-medium text-navy-950 underline"
          >
            My Account
          </Link>
          .
        </p>
      </div>

      <div className="max-w-2xl space-y-6">
        {!org && !loadError ? (
          <div
            className="flex items-center gap-2 rounded-2xl border border-navy-950/[0.06] bg-surface px-4 py-8 text-[14px] text-ink-600"
            aria-busy
          >
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading organization settings…
          </div>
        ) : null}

        {loadError ? (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800">
            Could not load organization settings. Refresh the page or try again
            later.
          </p>
        ) : null}

        {org ? (
          <>
            <OrgDetailsSettings
              initialName={org.name}
              initialType={org.type}
              initialWebsite={org.website}
              memberCount={org.memberCount}
              canEdit={canEdit}
            />
            <OrgPublicIntakeSettings
              canEdit={canEdit}
              initialSettings={intake}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}