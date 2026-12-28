import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AccountSettingsView } from "@/components/settings/account-settings-view";

export const metadata: Metadata = {
  title: "My Account — Lawstack",
  description: "Manage your personal Lawstack account details and preferences.",
};

export default async function AccountSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AccountSettingsView
      session={{
        email: session.email,
        orgName: session.orgName,
        orgType: session.orgType,
        accessTier: session.accessTier,
        role: session.role,
        isSuperAdmin: session.isSuperAdmin,
      }}
    />
  );
}