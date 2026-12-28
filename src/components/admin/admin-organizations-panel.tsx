"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { ScopeBadge } from "@/components/settings/scope-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import {
  canEditMemberRole,
  formatAccessTierLabel,
  formatOrgRoleDisplay,
  isOrgAdminRole,
  type AccessTier,
} from "@/lib/auth/roles";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";

export interface AdminOrgMemberRow {
  id: string;
  userId: string;
  email: string;
  role: string;
  accessTier: AccessTier;
  isSuperAdmin: boolean;
  createdAt: string;
}

export interface AdminOrganizationRow {
  id: string;
  name: string;
  type: string;
  createdAt: string;
  caseCount: number;
  pendingInviteCount: number;
  orgAdminCount: number;
  members: AdminOrgMemberRow[];
}

const ROLE_OPTIONS = [
  { value: "OWNER", label: "Org Admin (Owner)" },
  { value: "ADMIN", label: "Org Admin" },
  { value: "ATTORNEY", label: "End User · Lawyer" },
  { value: "PARALEGAL", label: "End User · Paralegal" },
  { value: "VIEWER", label: "End User · Viewer" },
] as const;

function tierBadgeClass(tier: AccessTier): string {
  if (tier === "SUPER_ADMIN") return "bg-navy-950 text-white";
  if (tier === "ORG_ADMIN") return "bg-brand-50 text-brand-700";
  return "bg-surface text-ink-700";
}

export function AdminOrganizationsPanel({
  superAdminEmail,
}: {
  superAdminEmail: string;
}) {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<
    AdminOrganizationRow[] | null
  >(null);
  const [loadError, setLoadError] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/admin/organizations", {
          credentials: "same-origin",
          headers,
        });
        if (!res.ok) {
          if (!cancelled) setLoadError(true);
          return;
        }
        const data = (await res.json()) as {
          organizations?: AdminOrganizationRow[];
        };
        if (!cancelled) {
          setOrganizations(data.organizations ?? []);
        }
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRoleUpdate = async (
    orgId: string,
    member: AdminOrgMemberRow,
    nextRole: string,
  ) => {
    if (member.role === nextRole) return;
    setBusyMemberId(member.id);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/admin/organizations", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ memberId: member.id, role: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to update role.");
      }

      const updated = data.member as AdminOrgMemberRow;
      setOrganizations((prev) => {
        if (!prev) return prev;
        return prev.map((org) => {
          if (org.id !== orgId) return org;
          const nextMembers = org.members.map((m) =>
            m.id === updated.id ? updated : m,
          );
          return {
            ...org,
            members: nextMembers,
            orgAdminCount: nextMembers.filter((m) => isOrgAdminRole(m.role))
              .length,
          };
        });
      });
      toast.success(
        `Updated ${updated.email} to ${formatOrgRoleDisplay(updated.role, {
          includeOwnerSuffix: true,
        })}`,
      );
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update member role.",
      );
    } finally {
      setBusyMemberId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Platform Admin</p>
          <ScopeBadge scope="platform" detail={superAdminEmail} />
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-navy-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span className="truncate">Super Admin</span>
          </span>
        </div>
        <h1 className="heading-display mt-2 text-[25px] sm:text-[32px]">
          Users &amp; Organizations
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Assign Org Admins and End Users across customer organizations. Org
          Admins can invite teammates and update only their own Granola key;
          platform AI API keys remain restricted to Super Admin.
        </p>
      </div>

      {organizations === null ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading organizations…
          </CardContent>
        </Card>
      ) : loadError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Could not load organizations. Refresh to try again.
          </CardContent>
        </Card>
      ) : organizations.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No organizations found yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {organizations.map((org) => (
            <Card key={org.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="h-4 w-4 shrink-0 text-primary" />
                    {org.name}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">
                      {formatOrgTypeLabel(org.type)}
                    </Badge>
                    <Badge variant="outline">
                      <Users className="mr-1 h-3 w-3" />
                      {org.members.length}{" "}
                      {org.members.length === 1 ? "member" : "members"}
                    </Badge>
                    {org.pendingInviteCount > 0 && (
                      <Badge variant="outline">
                        {org.pendingInviteCount} pending{" "}
                        {org.pendingInviteCount === 1 ? "invite" : "invites"}
                      </Badge>
                    )}
                  </div>
                </div>
                <CardDescription>
                  {org.orgAdminCount}{" "}
                  {org.orgAdminCount === 1 ? "Org Admin" : "Org Admins"} ·{" "}
                  {org.caseCount} {org.caseCount === 1 ? "matter" : "matters"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border/60">
                  {org.members.map((member) => {
                    const isBusy = busyMemberId === member.id;
                    return (
                      <li
                        key={member.id}
                        className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="break-all text-sm font-medium text-navy-950">
                              {member.email}
                            </span>
                            <Badge
                              variant="secondary"
                              className={tierBadgeClass(member.accessTier)}
                            >
                              {formatAccessTierLabel(member.accessTier)}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Joined{" "}
                            {new Date(member.createdAt).toLocaleDateString()}
                          </p>
                        </div>

                        <Select
                          value={member.role}
                          disabled={isBusy}
                          onValueChange={(value: string | null) => {
                            if (value) {
                              void handleRoleUpdate(org.id, member, value);
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 w-[195px] text-xs">
                            <SelectValue>
                              {formatOrgRoleDisplay(member.role, {
                                includeOwnerSuffix: true,
                              })}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {ROLE_OPTIONS.map((opt) => {
                              const allowed =
                                opt.value === member.role ||
                                canEditMemberRole({
                                  actorRole: "OWNER",
                                  actorIsSuperAdmin: true,
                                  actorUserId: "super-admin",
                                  targetRole: member.role,
                                  targetUserId: member.userId,
                                  nextRole: opt.value,
                                  orgAdminCount: org.orgAdminCount,
                                }).ok;
                              return (
                                <SelectItem
                                  key={opt.value}
                                  value={opt.value}
                                  disabled={!allowed}
                                >
                                  {opt.label}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
