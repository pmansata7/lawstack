import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import {
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PATH,
  isSuperAdminSession,
} from "@/lib/auth/super-admin";
import { AdminOrganizationsPanel } from "@/components/admin/admin-organizations-panel";

export const metadata: Metadata = {
  title: "Super Admin — Users & Organizations · Lawstack",
  description:
    "Manage organizations, Org Admins, and End Users across Lawstack.",
};

export const dynamic = "force-dynamic";

export default async function AdminOrganizationsPage() {
  const session = await getSession();
  if (!session) {
    redirect(
      `/login?redirect=${encodeURIComponent(`${SUPER_ADMIN_PATH}/organizations`)}`,
    );
  }
  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <AdminOrganizationsPanel superAdminEmail={SUPER_ADMIN_EMAIL} />
    </div>
  );
}