"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import {
  canInviteOrgMembers,
  canManageOrgMembers,
  type AccessTier,
  type OrgRoleValue,
} from "@/lib/auth/roles";
import {
  TeamAccessPanel,
  type TeamInvitationRow,
  type TeamMemberRow,
} from "@/components/settings/team-access-panel";
import { ScopeBadge } from "@/components/settings/scope-badge";

type SessionSnapshot = {
  id: string;
  email: string;
  role: OrgRoleValue;
  accessTier: AccessTier;
  isSuperAdmin: boolean;
  orgName: string;
};

export function TeamSettingsView({ session }: { session: SessionSnapshot }) {
  const [members, setMembers] = useState<TeamMemberRow[] | null>(null);
  const [invitations, setInvitations] = useState<TeamInvitationRow[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState(false);

  const canManage = canManageOrgMembers(session);
  const canInvite = canInviteOrgMembers(session);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const [membersRes, invRes] = await Promise.all([
          fetch("/api/settings/members", {
            credentials: "same-origin",
            headers,
          }),
          canInvite
            ? fetch("/api/settings/invitations", {
                credentials: "same-origin",
                headers,
              })
            : Promise.resolve(null),
        ]);

        if (!membersRes.ok) {
          if (!cancelled) setLoadError(true);
          return;
        }
        if (invRes && !invRes.ok) {
          if (!cancelled) setLoadError(true);
          return;
        }

        const [membersData, invData] = await Promise.all([
          membersRes.json() as Promise<{ members?: TeamMemberRow[] }>,
          invRes
            ? (invRes.json() as Promise<{ invitations?: TeamInvitationRow[] }>)
            : Promise.resolve({ invitations: [] }),
        ]);

        if (cancelled) return;
        if (!membersData.members) {
          setLoadError(true);
          return;
        }
        setMembers(membersData.members);
        setInvitations(invData.invitations ?? []);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canInvite]);

  const loaded = members !== null && invitations !== null;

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

      {!loaded && !loadError ? (
        <div className="flex items-center justify-center gap-2 py-16 text-ink-500">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          <span className="text-[14px]">Loading team…</span>
        </div>
      ) : loadError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800">
          Could not load team data. Refresh the page or try again in a moment.
        </p>
      ) : (
        <TeamAccessPanel
          orgName={session.orgName}
          currentUserId={session.id}
          currentUserEmail={session.email}
          currentUserRole={session.role}
          currentUserAccessTier={session.accessTier}
          isSuperAdmin={session.isSuperAdmin}
          canManage={canManage}
          canInvite={canInvite}
          initialMembers={members!}
          initialInvitations={invitations!}
        />
      )}
    </div>
  );
}