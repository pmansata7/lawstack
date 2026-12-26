import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import {
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PATH,
  isSuperAdminEmail,
  isSuperAdminSession,
} from "@/lib/auth/super-admin";
import { isOrgAdminRole, resolveAccessTier } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import {
  AdminOrganizationsPanel,
  type AdminOrganizationRow,
} from "@/components/admin/admin-organizations-panel";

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

  const rawOrgs = await prisma.organization.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      createdAt: true,
      members: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          userId: true,
          email: true,
          role: true,
          createdAt: true,
        },
      },
      _count: {
        select: {
          cases: true,
          invitations: {
            where: { status: "PENDING" },
          },
        },
      },
    },
  });

  const organizations: AdminOrganizationRow[] = rawOrgs.map((org) => ({
    id: org.id,
    name: org.name,
    type: org.type,
    createdAt: org.createdAt.toISOString(),
    caseCount: org._count.cases,
    pendingInviteCount: org._count.invitations,
    orgAdminCount: org.members.filter((m) => isOrgAdminRole(m.role)).length,
    members: org.members.map((m) => {
      const superAdmin = isSuperAdminEmail(m.email);
      return {
        id: m.id,
        userId: m.userId,
        email: m.email,
        role: m.role,
        accessTier: resolveAccessTier({
          email: m.email,
          role: m.role,
          isSuperAdmin: superAdmin,
        }),
        isSuperAdmin: superAdmin,
        createdAt: m.createdAt.toISOString(),
      };
    }),
  }));

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <AdminOrganizationsPanel
        superAdminEmail={SUPER_ADMIN_EMAIL}
        initialOrganizations={organizations}
      />
    </div>
  );
}
