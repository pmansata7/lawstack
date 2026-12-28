import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import {
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PATH,
  isSuperAdminSession,
} from "@/lib/auth/super-admin";
import {
  getPlatformEnvStatus,
  listOrganizationAiSettingsForSuperAdmin,
} from "@/lib/admin/ai-settings-admin";
import { AdminApiKeysPanelLazy } from "@/components/admin/admin-api-keys-panel-lazy";

export const metadata: Metadata = {
  title: "Super Admin — Platform AI & Routing · Lawstack",
  description:
    "Super admin controls for Lawstack platform credentials and per-organization AI model routing.",
};

export default async function AdminPage() {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(SUPER_ADMIN_PATH)}`);
  }
  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  const [organizations, platformEnv] = await Promise.all([
    listOrganizationAiSettingsForSuperAdmin(),
    getPlatformEnvStatus(),
  ]);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <AdminApiKeysPanelLazy
        superAdminEmail={SUPER_ADMIN_EMAIL}
        currentOrgId={session.orgId}
        platformEnv={platformEnv}
        initialOrganizations={organizations}
      />
    </div>
  );
}
