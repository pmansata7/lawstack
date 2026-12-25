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
import { AdminApiKeysPanel } from "@/components/admin/admin-api-keys-panel";

export const metadata: Metadata = {
  title: "Super Admin — Platform Keys & AI · Lawstack",
  description:
    "Super admin status for Lawstack platform environment keys and organization AI model routing.",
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
    Promise.resolve(getPlatformEnvStatus()),
  ]);

  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <AdminApiKeysPanel
        superAdminEmail={SUPER_ADMIN_EMAIL}
        currentOrgId={session.orgId}
        platformEnv={platformEnv}
        initialOrganizations={organizations}
      />
    </div>
  );
}
