import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { TeamSettingsView } from "@/components/settings/team-settings-view";

export const dynamic = "force-dynamic";

export default async function TeamSettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <TeamSettingsView
      session={{
        id: session.id,
        email: session.email,
        role: session.role,
        accessTier: session.accessTier,
        isSuperAdmin: session.isSuperAdmin,
        orgName: session.orgName,
      }}
    />
  );
}