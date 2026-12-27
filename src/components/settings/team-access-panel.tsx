"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  accessTierSummaryForViewer,
  canEditMemberRole,
  canRemoveOrgMember,
  formatAccessTierLabel,
  formatMemberAccessTierLabel,
  formatOrgRoleDisplay,
  INVITABLE_ROLE_OPTIONS,
  invitableRoleOptionsForSession,
  isOrgAdminRole,
  type AccessTier,
  type InvitableOrgRole,
} from "@/lib/auth/roles";

export interface TeamMemberRow {
  id: string;
  userId: string;
  email: string;
  role: string;
  accessTier: AccessTier;
  isSuperAdmin: boolean;
  isCurrentUser: boolean;
  createdAt: string;
}

export interface TeamInvitationRow {
  id: string;
  email: string;
  role: string;
  accessTier: AccessTier;
  status: "PENDING" | "EXPIRED" | "ACCEPTED" | "REVOKED";
  invitedByEmail: string;
  expiresAt: string;
  createdAt: string;
  acceptedAt: string | null;
  inviteUrl: string | null;
}

interface TeamAccessPanelProps {
  orgName: string;
  currentUserId: string;
  currentUserEmail: string;
  currentUserRole: string;
  currentUserAccessTier: AccessTier;
  isSuperAdmin: boolean;
  canManage: boolean;
  canInvite: boolean;
  initialMembers: TeamMemberRow[];
  initialInvitations: TeamInvitationRow[];
}

function tierBadgeClass(tier: AccessTier): string {
  if (tier === "SUPER_ADMIN") {
    return "bg-navy-950 text-white hover:bg-navy-950";
  }
  if (tier === "ORG_ADMIN") {
    return "bg-brand-50 text-brand-700";
  }
  return "bg-surface text-ink-700";
}

export function TeamAccessPanel({
  orgName,
  currentUserId,
  currentUserEmail,
  currentUserRole,
  currentUserAccessTier,
  isSuperAdmin,
  canManage,
  canInvite,
  initialMembers,
  initialInvitations,
}: TeamAccessPanelProps) {
  const router = useRouter();
  const [members, setMembers] = useState<TeamMemberRow[]>(initialMembers);
  const [invitations, setInvitations] =
    useState<TeamInvitationRow[]>(initialInvitations);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<InvitableOrgRole>("ATTORNEY");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [latestInviteLink, setLatestInviteLink] = useState<{
    email: string;
    url: string;
    emailSent: boolean;
    warning: string | null;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);

  const orgAdminCount = members.filter((m) => isOrgAdminRole(m.role)).length;
  const invitableRoles = invitableRoleOptionsForSession({
    id: currentUserId,
    email: undefined,
    role: currentUserRole,
    isSuperAdmin,
  });
  const selectedRoleOption = invitableRoles.find(
    (option) => option.value === inviteRole,
  );
  const pendingInvitations = invitations.filter(
    (inv) => inv.status === "PENDING" || inv.status === "EXPIRED",
  );

  const visibleTierSummary = accessTierSummaryForViewer(currentUserEmail);

  const resolvedInviteRole: InvitableOrgRole = invitableRoles.some(
    (option) => option.value === inviteRole,
  )
    ? inviteRole
    : "ATTORNEY";

  const copyLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      toast.success("Invitation link copied");
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      toast.error("Could not copy invitation link");
    }
  };

  const handleInvite = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canInvite || inviting) return;

    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      setInviteError("Enter an email address to invite.");
      return;
    }

    setInviting(true);
    setInviteError(null);

    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/settings/invitations", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          email: trimmedEmail,
          role: resolvedInviteRole,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data.error === "string"
            ? data.error
            : "Could not send invitation.";
        setInviteError(message);
        toast.error(message);
        return;
      }

      const created = data.invitation as TeamInvitationRow;
      setInvitations((prev) => [
        created,
        ...prev.filter((item) => item.id !== created.id),
      ]);
      setInviteEmail("");
      setLatestInviteLink(
        created.inviteUrl
          ? {
              email: created.email,
              url: created.inviteUrl,
              emailSent: Boolean(data.emailSent),
              warning:
                typeof data.emailWarning === "string"
                  ? data.emailWarning
                  : null,
            }
          : null,
      );

      if (data.emailSent) {
        toast.success(`Invitation emailed to ${created.email}`);
      } else {
        toast.success(
          `Invitation created for ${created.email} — share the invite link below`,
        );
      }
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not send invitation.";
      setInviteError(message);
      toast.error(message);
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvite = async (invitationId: string) => {
    setBusyInviteId(invitationId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/settings/invitations/${invitationId}`, {
        method: "POST",
        credentials: "same-origin",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to resend invitation.");
      }

      const updated = data.invitation as TeamInvitationRow;
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === updated.id ? updated : inv)),
      );
      if (data.emailSent) {
        toast.success(`Resent invitation to ${updated.email}`);
      } else {
        toast.success("Invitation link refreshed — copy and share it directly");
      }
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to resend invitation.",
      );
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setBusyInviteId(invitationId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/settings/invitations/${invitationId}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to revoke invitation.");
      }
      setInvitations((prev) =>
        prev.map((inv) =>
          inv.id === invitationId
            ? { ...inv, status: "REVOKED", inviteUrl: null }
            : inv,
        ),
      );
      toast.success("Invitation revoked");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to revoke invitation.",
      );
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleRoleChange = async (member: TeamMemberRow, nextRole: string) => {
    if (member.role === nextRole) return;
    setBusyMemberId(member.id);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/settings/members/${member.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to update role.");
      }
      const updated = data.member as TeamMemberRow;
      setMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m)),
      );
      toast.success(
        `Updated ${updated.email} to ${formatOrgRoleDisplay(updated.role)}`,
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

  const handleRemoveMember = async (member: TeamMemberRow) => {
    setBusyMemberId(member.id);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/settings/members/${member.id}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to remove member.");
      }
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      toast.success(`Removed ${member.email} from ${orgName}`);
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove member.",
      );
    } finally {
      setBusyMemberId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 3-Tier Access Model Overview */}
      <div
        className={`grid gap-3 ${
          visibleTierSummary.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
        }`}
      >
        {visibleTierSummary.map((item) => {
          const isMine = item.tier === currentUserAccessTier;
          return (
            <div
              key={item.tier}
              className={`rounded-2xl border p-4 transition-colors ${
                isMine
                  ? "border-navy-950/20 bg-white shadow-2xs"
                  : "border-border/70 bg-surface/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-950">
                  {item.tier === "SUPER_ADMIN" ? (
                    <ShieldCheck className="h-4 w-4 text-navy-950" />
                  ) : item.tier === "ORG_ADMIN" ? (
                    <Shield className="h-4 w-4 text-brand-600" />
                  ) : (
                    <Users className="h-4 w-4 text-ink-500" />
                  )}
                  {item.title}
                </span>
                {isMine && (
                  <Badge
                    variant="secondary"
                    className={tierBadgeClass(item.tier)}
                  >
                    Your tier
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-500">{item.subtitle}</p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-600">
                {item.capabilities.map((cap) => (
                  <li key={cap} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-400" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Invite User Card — Org Admins, lawyers, and paralegals */}
      {canInvite && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 shrink-0 text-primary" />
              Invite teammate
            </CardTitle>
            <CardDescription>
              Invite lawyers, paralegals, or additional Org Admins to{" "}
              {orgName}. Each teammate connects their own personal Granola key
              in Integrations; platform AI keys remain centrally managed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleInvite} className="space-y-4" noValidate>
              <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">Email address</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="counsel@firm.com"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (inviteError) setInviteError(null);
                    }}
                    disabled={inviting}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="invite-role">Access role</Label>
                  <Select
                    value={resolvedInviteRole}
                    onValueChange={(value: string | null) => {
                      if (
                        value === "ADMIN" ||
                        value === "ATTORNEY" ||
                        value === "PARALEGAL" ||
                        value === "VIEWER"
                      ) {
                        setInviteRole(value);
                      }
                    }}
                    disabled={inviting}
                  >
                    <SelectTrigger id="invite-role" className="w-full">
                      <SelectValue>
                        {selectedRoleOption?.shortLabel ?? "Lawyer (End User)"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {invitableRoles.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {selectedRoleOption && (
                <p className="text-xs text-muted-foreground">
                  {selectedRoleOption.description}
                </p>
              )}

              {inviteError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {inviteError}
                </p>
              )}

              <Button
                type="submit"
                size="sm"
                disabled={inviting || !inviteEmail.trim()}
              >
                {inviting ? (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="mr-2 h-3.5 w-3.5" />
                )}
                Send invitation
              </Button>
            </form>

            {latestInviteLink && (
              <div className="rounded-xl border border-border bg-surface/70 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-navy-950">
                    Invitation link for {latestInviteLink.email}
                  </p>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void copyLink("latest-invite", latestInviteLink.url)
                    }
                  >
                    {copiedId === "latest-invite" ? (
                      <Check className="mr-1 h-3 w-3" />
                    ) : (
                      <Copy className="mr-1 h-3 w-3" />
                    )}
                    Copy link
                  </Button>
                </div>
                <p className="mt-1.5 break-all font-mono text-[11px] text-ink-600">
                  {latestInviteLink.url}
                </p>
                {!latestInviteLink.emailSent && latestInviteLink.warning && (
                  <p className="mt-1.5 text-ink-500">
                    Email delivery skipped ({latestInviteLink.warning}). Share
                    this direct link with your teammate.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pending Invitations */}
      {canInvite && pendingInvitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Pending invitations ({pendingInvitations.length})
            </CardTitle>
            <CardDescription>
              Active invites expire after 14 days. You can copy a direct join
              link, resend the email, or revoke access at any time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/60">
              {pendingInvitations.map((inv) => {
                const isBusy = busyInviteId === inv.id;
                return (
                  <li
                    key={inv.id}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all text-sm font-medium text-navy-950">
                          {inv.email}
                        </span>
                        <Badge
                          variant="secondary"
                          className={tierBadgeClass(inv.accessTier)}
                        >
                          {formatOrgRoleDisplay(inv.role)}
                        </Badge>
                        {inv.status === "EXPIRED" && (
                          <Badge variant="outline" className="text-destructive">
                            Expired
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Invited by {inv.invitedByEmail} · Expires{" "}
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {inv.inviteUrl && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => void copyLink(inv.id, inv.inviteUrl!)}
                        >
                          {copiedId === inv.id ? (
                            <Check className="mr-1 h-3 w-3" />
                          ) : (
                            <Copy className="mr-1 h-3 w-3" />
                          )}
                          Copy link
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleResendInvite(inv.id)}
                      >
                        {isBusy ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-1 h-3 w-3" />
                        )}
                        Resend
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={() => void handleRevokeInvite(inv.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="mr-1 h-3 w-3" />
                        Revoke
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Organization Members */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Organization members ({members.length})
              </CardTitle>
              <CardDescription>
                {canManage
                  ? "Promote end users to Org Admin or adjust member access."
                  : canInvite
                    ? "Invite lawyers and paralegals from the card above. Org Admins manage roles."
                    : "Members of your organization. Ask an Org Admin if you need to invite someone."}
              </CardDescription>
            </div>
            <Button size="xs" variant="outline" asChild>
              <Link href="/settings/integrations">
                <KeyRound className="mr-1.5 h-3 w-3" />
                My Granola key
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border/60">
            {members.map((member) => {
              const isBusy = busyMemberId === member.id;
              const roleOptions =
                isSuperAdmin || currentUserRole.toUpperCase() === "OWNER"
                  ? [
                      { value: "OWNER", label: "Org Admin (Owner)" },
                      ...INVITABLE_ROLE_OPTIONS.map((o) => ({
                        value: o.value,
                        label: o.shortLabel,
                      })),
                    ]
                  : INVITABLE_ROLE_OPTIONS.map((o) => ({
                      value: o.value,
                      label: o.shortLabel,
                    }));

              const canEditAnyRole =
                canManage &&
                roleOptions.some(
                  (opt) =>
                    opt.value !== member.role &&
                    canEditMemberRole({
                      actorRole: currentUserRole,
                      actorIsSuperAdmin: isSuperAdmin,
                      actorUserId: currentUserId,
                      targetRole: member.role,
                      targetUserId: member.userId,
                      nextRole: opt.value,
                      orgAdminCount,
                    }).ok,
                );

              const removeCheck = canRemoveOrgMember({
                actorRole: currentUserRole,
                actorIsSuperAdmin: isSuperAdmin,
                actorUserId: currentUserId,
                targetRole: member.role,
                targetUserId: member.userId,
                orgAdminCount,
              });

              return (
                <li
                  key={member.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all text-sm font-medium text-navy-950">
                        {member.email}
                      </span>
                      {member.isCurrentUser && (
                        <Badge variant="outline" className="text-[11px]">
                          You
                        </Badge>
                      )}
                      <Badge
                        variant="secondary"
                        className={tierBadgeClass(
                          member.accessTier === "SUPER_ADMIN" &&
                            !isSuperAdminEmail(currentUserEmail)
                            ? "ORG_ADMIN"
                            : member.accessTier,
                        )}
                      >
                        {formatMemberAccessTierLabel(member, currentUserEmail)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatOrgRoleDisplay(member.role, {
                        includeOwnerSuffix: true,
                      })}{" "}
                      · Joined {new Date(member.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2">
                      {canEditAnyRole ? (
                        <Select
                          value={member.role}
                          disabled={isBusy}
                          onValueChange={(value: string | null) => {
                            if (value) void handleRoleChange(member, value);
                          }}
                        >
                          <SelectTrigger className="h-8 w-[170px] text-xs">
                            <SelectValue>
                              {formatOrgRoleDisplay(member.role, {
                                includeOwnerSuffix: true,
                              })}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {roleOptions.map((opt) => {
                              const allowed =
                                opt.value === member.role ||
                                canEditMemberRole({
                                  actorRole: currentUserRole,
                                  actorIsSuperAdmin: isSuperAdmin,
                                  actorUserId: currentUserId,
                                  targetRole: member.role,
                                  targetUserId: member.userId,
                                  nextRole: opt.value,
                                  orgAdminCount,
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
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          {formatOrgRoleDisplay(member.role, {
                            includeOwnerSuffix: true,
                          })}
                        </Badge>
                      )}

                      {removeCheck.ok && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                          disabled={isBusy}
                          aria-label={`Remove ${member.email}`}
                          onClick={() => void handleRemoveMember(member)}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
