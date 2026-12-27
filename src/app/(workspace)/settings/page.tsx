import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { OrgDetailsSettings } from "@/components/settings/org-details-settings";
import { OrgPublicIntakeSettings } from "@/components/settings/org-public-intake-settings";
import { ScopeBadge } from "@/components/settings/scope-badge";
import { canEditOrganizationDetails } from "@/lib/settings/organization-details";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const org = await prisma.organization.findUnique({
    where: { id: session.orgId },
    select: {
      name: true,
      type: true,
      website: true,
      intakeSlug: true,
      publicIntakeEnabled: true,
      _count: {
        select: {
          members: true,
        },
      },
    },
  });

  if (!org) return null;

  const canEditOrg = canEditOrganizationDetails(
    session.role,
    session.isSuperAdmin,
  );

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Organization</p>
          <ScopeBadge scope="organization" detail={org.name} />
        </div>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
          General &amp; Intake URL
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Shared across all members and matters in{" "}
          <span className="font-medium text-navy-950">{org.name}</span>.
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
        <OrgDetailsSettings
          initialName={org.name}
          initialType={org.type}
          initialWebsite={org.website}
          memberCount={org._count.members}
          canEdit={canEditOrg}
        />

        <OrgPublicIntakeSettings
          initialSlug={org.intakeSlug}
          canEdit={canEditOrg}
        />
      </div>
    </div>
  );
}
