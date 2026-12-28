import { getSession } from "@/lib/auth/session";
import { SettingsOrganizationView } from "@/components/settings/settings-organization-view";
import { canEditOrganizationDetails } from "@/lib/settings/organization-details";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const canEditOrg = canEditOrganizationDetails(
    session.role,
    session.isSuperAdmin,
  );

  return (
    <SettingsOrganizationView
      canEdit={canEditOrg}
      fallbackOrgName={session.orgName}
    />
  );
}