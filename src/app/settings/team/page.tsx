import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession } from "@/lib/auth/session";
import {
  canInviteOrgMembers,
  canManageOrgMembers,
  resolveAccessTier,
} from "@/lib/auth/roles";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  buildInvitationAcceptUrl,
  isInvitationExpired,
} from "@/lib/auth/invitations";
import { prisma } from "@/lib/prisma";
import {
  TeamAccessPanel,
  type TeamInvitationRow,
  type TeamMemberRow,
} from "@/components/settings/team-access-panel";
import { ScopeBadge } from "@/components/settings/scope-badge";

export const dynamic = "force-dynamic";

async function resolveOrigin(): Promise<string | undefined> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "https";
    if (host) {
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback to configured site URL
  }
  return undefined;
}

export default async function TeamSettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const canManage = canManageOrgMembers(session);
  const canInvite = canInviteOrgMembers(session);

  const [rawMembers, rawInvitations, origin] = await Promise.all([
    prisma.orgMember.findMany({
      where: { organizationId: session.orgId },
      orderBy: [{ createdAt: "asc" }],
      select: {
        id: true,
        userId: true,
        email: true,
        role: true,
        createdAt: true,
      },
    }),
    canInvite
      ? prisma.orgInvitation.findMany({
          where: { organizationId: session.orgId },
          orderBy: [{ createdAt: "desc" }],
          take: 50,
        })
      : Promise.resolve([]),
    resolveOrigin(),
  ]);

  const members: TeamMemberRow[] = rawMembers.map((m) => {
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
      isCurrentUser: m.userId === session.id,
      createdAt: m.createdAt.toISOString(),
    };
  });

  const invitations: TeamInvitationRow[] = rawInvitations.map((inv) => {
    const expired =
      inv.status === "PENDING" && isInvitationExpired(inv.expiresAt);
    const status = expired ? "EXPIRED" : inv.status;
    return {
      id: inv.id,
      email: inv.email,
      role: inv.role,
      accessTier: resolveAccessTier({ email: inv.email, role: inv.role }),
      status,
      invitedByEmail: inv.invitedByEmail,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
      acceptedAt: inv.acceptedAt ? inv.acceptedAt.toISOString() : null,
      inviteUrl:
        status === "PENDING"
          ? buildInvitationAcceptUrl(inv.token, origin)
          : null,
    };
  });

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Organization</p>
          <ScopeBadge scope="organization" detail={session.orgName} />
        </div>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
          Team &amp; Access
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-600 sm:text-[14.5px]">
          Manage {session.orgName} members, invitations, and role permissions.
        </p>
      </div>

      <TeamAccessPanel
        orgName={session.orgName}
        currentUserId={session.id}
        currentUserEmail={session.email}
        currentUserRole={session.role}
        currentUserAccessTier={session.accessTier}
        isSuperAdmin={session.isSuperAdmin}
        canManage={canManage}
        canInvite={canInvite}
        initialMembers={members}
        initialInvitations={invitations}
      />
    </div>
  );
}
