"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  isClientIntakeLinkExpired,
  isSubmittedIntakeLinkReusable,
} from "@/lib/client-intake/dedupe-helpers";
import { isLawFirmInvitation } from "@/lib/client-intake/public-lifecycle";
import {
  intakeSourceLabel,
  inviteDisplayStatus,
  inviteStatusLabel,
} from "@/lib/client-intake/inbox-labels";
import type { SerializedInboxLink } from "@/lib/client-intake/inbox-links";
import { intakeKindLabel } from "@/lib/client-intake/intake-kind";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { useFirmIntakePublicUrl } from "@/components/client-intake/use-firm-intake-public-url";
import { Ban, Copy, Loader2, Mail, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

type InboxLink = SerializedInboxLink;

type InboxTab = "invitations" | "submitted";

export function ClientIntakeInbox({
  filterCaseId,
  firmUrl: firmUrlProp,
  initialLinks,
}: {
  filterCaseId?: string | null;
  /** When omitted, loads from `GET /api/settings/org-intake` on the client. */
  firmUrl?: string | null;
  initialLinks?: InboxLink[];
}) {
  const firmUrlFromApi = useFirmIntakePublicUrl();
  const firmUrl =
    firmUrlProp !== undefined ? firmUrlProp : (firmUrlFromApi ?? null);

  const [links, setLinks] = useState<InboxLink[]>(initialLinks ?? []);
  const [loading, setLoading] = useState(initialLinks === undefined);
  const [tab, setTab] = useState<InboxTab>("invitations");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emailingLinkId, setEmailingLinkId] = useState<string | null>(null);
  const [emailRecipient, setEmailRecipient] = useState("");

  const load = useCallback(async () => {
    const headers = await getAuthFetchHeaders();
    const qs = new URLSearchParams({ scope: "inbox" });
    if (filterCaseId) qs.set("caseId", filterCaseId);
    const res = await fetch(`/api/client-intake-links?${qs}`, {
      credentials: "same-origin",
      headers,
    });
    if (!res.ok) return;
    const data = await res.json();
    setLinks(data.links ?? []);
  }, [filterCaseId]);

  useEffect(() => {
    if (initialLinks !== undefined) {
      return;
    }
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [initialLinks, load]);

  const { invitations, submitted } = useMemo(() => {
    const invitations: InboxLink[] = [];
    const submitted: InboxLink[] = [];
    for (const link of links) {
      if (link.status === "COMPLETED") submitted.push(link);
      else if (isLawFirmInvitation(link)) invitations.push(link);
    }
    return { invitations, submitted };
  }, [links]);

  const visible = tab === "invitations" ? invitations : submitted;

  const copyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.message("Copied");
  };

  const copySubmittedUploadUrl = async (link: InboxLink) => {
    const expired = isClientIntakeLinkExpired({ expiresAt: link.expiresAt });
    setBusyId(link.id);
    try {
      if (expired) {
        const headers = await getAuthFetchHeaders();
        const res = await fetch(`/api/client-intake-links/${link.id}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers,
          body: JSON.stringify({ renewExpiry: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Could not renew upload link");
        await load();
      }
      await navigator.clipboard.writeText(link.url);
      toast.success(
        expired
          ? "Upload link renewed for 30 days and copied"
          : "Upload link copied",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not copy upload link");
    } finally {
      setBusyId(null);
    }
  };

  const openEmailUploadForm = (link: InboxLink) => {
    if (emailingLinkId === link.id) {
      setEmailingLinkId(null);
      setEmailRecipient("");
      return;
    }
    setEmailingLinkId(link.id);
    setEmailRecipient(link.clientEmail ?? "");
  };

  const sendSubmittedUploadEmail = async (link: InboxLink) => {
    const trimmedEmail = emailRecipient.trim();
    if (!trimmedEmail) {
      toast.error("Enter a client email address.");
      return;
    }
    setBusyId(link.id);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/client-intake-links/${link.id}/send-email`, {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          email: trimmedEmail,
          clientName: link.clientName ?? link.label ?? undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not email upload link");
      toast.success(`Document upload link emailed to ${trimmedEmail}`);
      setEmailingLinkId(null);
      setEmailRecipient("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not email upload link");
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (linkId: string) => {
    setBusyId(linkId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/client-intake-links/${linkId}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ revoke: true }),
      });
      if (!res.ok) throw new Error("Could not revoke");
      toast.message("Invite revoked");
      await load();
    } catch {
      toast.error("Could not revoke invite");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (linkId: string) => {
    setBusyId(linkId);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/client-intake-links/${linkId}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not delete");
      toast.message("Invite deleted");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete invite");
    } finally {
      setBusyId(null);
    }
  };

  const displayName = (link: InboxLink) =>
    link.clientName?.trim() || link.label?.trim() || link.clientEmail?.trim() || "Intake";

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === "invitations" ? "default" : "outline"}
          onClick={() => setTab("invitations")}
        >
          Invitations ({invitations.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "submitted" ? "default" : "outline"}
          onClick={() => setTab("submitted")}
        >
          Submitted ({submitted.length})
        </Button>
      </div>

      {filterCaseId && (
        <p className="mb-3 text-xs text-muted-foreground">
          Showing intakes for this matter only.{" "}
          <Link href="/dashboard/intake" className="underline">
            Show all
          </Link>
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading intakes…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-5 py-12 text-center text-sm text-muted-foreground">
          {tab === "invitations" ? (
            <>
              No open intake invitations. Send one from{" "}
              <Link href="/dashboard/cases/new" className="underline">
                New matter
              </Link>{" "}
              or a matter&apos;s Facts tab.
              {firmUrl && (
                <p className="mt-3 break-all font-mono text-xs text-ink-600">{firmUrl}</p>
              )}
            </>
          ) : (
            <>No submitted client intakes yet.</>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {visible.map((link) => {
            const displayStatus = inviteDisplayStatus({
              revokedAt: link.revokedAt ? new Date(link.revokedAt) : null,
              status: link.status,
              expiresAt: link.expiresAt ? new Date(link.expiresAt) : null,
            });
            const isInvite = link.status !== "COMPLETED";
            const canManage =
              isInvite && displayStatus !== "expired" && displayStatus !== "revoked";
            const canReuseForUpload = isSubmittedIntakeLinkReusable(link);
            const uploadExpired =
              canReuseForUpload && isClientIntakeLinkExpired({ expiresAt: link.expiresAt });

            return (
              <li
                key={link.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 sm:py-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-navy-950">{displayName(link)}</p>
                      <Badge variant="secondary" className="font-normal">
                        {inviteStatusLabel[displayStatus]}
                      </Badge>
                      <Badge variant="outline" className="text-xs font-normal">
                        {intakeSourceLabel[link.source]}
                      </Badge>
                      <Badge variant="outline" className="text-xs font-normal">
                        {intakeKindLabel[link.kind]}
                      </Badge>
                      {uploadExpired && (
                        <Badge
                          variant="outline"
                          className="border-amber-600/40 text-xs font-normal text-amber-800"
                        >
                          Upload link expired
                        </Badge>
                      )}
                    </div>
                    <p className="break-words text-xs text-muted-foreground">
                      {link.clientEmail && (
                        <span className="text-ink-700">{link.clientEmail}</span>
                      )}
                      {link.clientEmail && link.clientPhone && " · "}
                      {link.clientPhone && (
                        <span className="text-ink-700">{link.clientPhone}</span>
                      )}
                      {(link.clientEmail || link.clientPhone) && " · "}
                      {isInvite ? "Created" : "Submitted"}{" "}
                      {new Date(
                        (isInvite ? link.createdAt : link.completedAt) ?? link.updatedAt,
                      ).toLocaleString()}
                      {link.caseId && link.caseTitle && (
                        <>
                          {" · "}
                          <Link href={`/cases/${link.caseId}/facts`} className="underline">
                            {link.caseTitle}
                          </Link>
                        </>
                      )}
                      {(isInvite || canReuseForUpload) && (
                        <span className="mt-1 block truncate font-mono text-[11px]">{link.url}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {isInvite && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={Boolean(link.revokedAt) || busyId === link.id}
                        onClick={() => void copyUrl(link.url)}
                      >
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        Copy
                      </Button>
                    )}
                    {canManage && link.source === "LAWYER" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === link.id}
                        onClick={() => void revoke(link.id)}
                      >
                        <Ban className="mr-1.5 h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    )}
                    {isInvite && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === link.id}
                        onClick={() => void remove(link.id)}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    )}
                    {canReuseForUpload && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === link.id}
                          onClick={() => void copySubmittedUploadUrl(link)}
                        >
                          {uploadExpired ? (
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                          ) : (
                            <Copy className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {uploadExpired ? "Renew & copy" : "Copy upload link"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === link.id}
                          onClick={() => openEmailUploadForm(link)}
                        >
                          <Mail className="mr-1.5 h-3.5 w-3.5" />
                          Email upload link
                        </Button>
                      </>
                    )}
                    {!isInvite && link.caseId && (
                      <Button type="button" size="sm" variant="default" asChild>
                        <Link href={`/cases/${link.caseId}/facts`}>Review matter</Link>
                      </Button>
                    )}
                  </div>
                </div>

                {canReuseForUpload && emailingLinkId === link.id && (
                  <div className="flex flex-col gap-2 rounded-lg border border-navy-950/10 bg-paper/70 p-3 sm:flex-row sm:items-center">
                    <Input
                      type="email"
                      placeholder="client@example.com"
                      value={emailRecipient}
                      onChange={(e) => setEmailRecipient(e.target.value)}
                      className="h-8 bg-white text-sm sm:flex-1"
                      aria-label="Client email for document upload link"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === link.id}
                        onClick={() => void sendSubmittedUploadEmail(link)}
                      >
                        {busyId === link.id ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Send upload link
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === link.id}
                        onClick={() => {
                          setEmailingLinkId(null);
                          setEmailRecipient("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}