"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import {
  isClientIntakeLinkExpired,
  isSubmittedIntakeLinkReusable,
} from "@/lib/client-intake/dedupe-helpers";
import { intakeSourceLabel } from "@/lib/client-intake/inbox-labels";
import type { SerializedInboxLink } from "@/lib/client-intake/inbox-links";
import {
  CLIENT_INTAKE_KINDS,
  intakeKindLabel,
  type ClientIntakeKindValue,
} from "@/lib/client-intake/intake-kind";

export function ClientIntakeSharePanel({
  caseId,
  caseTitle,
  variant = "card",
}: {
  caseId?: string;
  caseTitle?: string | null;
  variant?: "card" | "inline";
}) {
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [kind, setKind] = useState<ClientIntakeKindValue>("CLIENT");
  const [expiresInDays, setExpiresInDays] = useState<string>("30");

  const [matterLinks, setMatterLinks] = useState<SerializedInboxLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(Boolean(caseId));
  const [selectedSubmittedId, setSelectedSubmittedId] = useState<string | null>(null);
  const [uploadEmailDraft, setUploadEmailDraft] = useState<{
    linkId: string;
    value: string;
  } | null>(null);
  const [uploadExpiryDraft, setUploadExpiryDraft] = useState<{
    linkId: string;
    value: string;
  } | null>(null);
  const [sendingUploadEmail, setSendingUploadEmail] = useState(false);
  const [copyingUploadLink, setCopyingUploadLink] = useState(false);
  const [showSeparateInvite, setShowSeparateInvite] = useState(false);

  const intakesHref = caseId
    ? `/dashboard/intake?caseId=${encodeURIComponent(caseId)}`
    : "/dashboard/intake";

  const loadMatterLinks = useCallback(async () => {
    if (!caseId) return;
    try {
      const headers = await getAuthFetchHeaders();
      const qs = new URLSearchParams({ scope: "inbox", caseId });
      const res = await fetch(`/api/client-intake-links?${qs}`, {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      setMatterLinks(Array.isArray(data.links) ? data.links : []);
    } catch {
      // Keep panel usable even if preload fails
    }
  }, [caseId]);

  useEffect(() => {
    if (!caseId) return;
    let active = true;
    void (async () => {
      await loadMatterLinks();
      if (active) setLoadingLinks(false);
    })();
    return () => {
      active = false;
    };
  }, [caseId, loadMatterLinks]);

  const submittedLinks = useMemo(
    () => matterLinks.filter((link) => isSubmittedIntakeLinkReusable(link)),
    [matterLinks],
  );

  const activeSubmitted = useMemo(() => {
    if (submittedLinks.length === 0) return null;
    return (
      submittedLinks.find((link) => link.id === selectedSubmittedId) ??
      submittedLinks[0]
    );
  }, [submittedLinks, selectedSubmittedId]);

  const activeSubmittedExpired = activeSubmitted
    ? isClientIntakeLinkExpired({ expiresAt: activeSubmitted.expiresAt })
    : false;

  const uploadEmail =
    activeSubmitted && uploadEmailDraft?.linkId === activeSubmitted.id
      ? uploadEmailDraft.value
      : (activeSubmitted?.clientEmail ?? "");

  const uploadExpiryOption =
    activeSubmitted && uploadExpiryDraft?.linkId === activeSubmitted.id
      ? uploadExpiryDraft.value
      : activeSubmittedExpired
        ? "30"
        : "keep";

  const displayName = (link: SerializedInboxLink) =>
    link.clientName?.trim() ||
    link.label?.trim() ||
    link.clientEmail?.trim() ||
    "Submitted intake";

  const copySubmittedUploadLink = async (link: SerializedInboxLink) => {
    const expired = isClientIntakeLinkExpired({ expiresAt: link.expiresAt });
    setCopyingUploadLink(true);
    try {
      if (expired) {
        const headers = await getAuthFetchHeaders();
        const renewRes = await fetch(`/api/client-intake-links/${link.id}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers,
          body: JSON.stringify({ renewExpiry: true }),
        });
        const renewData = await renewRes.json().catch(() => ({}));
        if (!renewRes.ok) {
          throw new Error(renewData.error ?? "Could not renew upload link");
        }
        await loadMatterLinks();
      }
      await navigator.clipboard.writeText(link.url);
      toast.success(
        expired
          ? "Upload link renewed for 30 days and copied to clipboard"
          : "Upload link copied to clipboard",
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not copy upload link",
      );
    } finally {
      setCopyingUploadLink(false);
    }
  };

  const emailSubmittedUploadLink = async (link: SerializedInboxLink) => {
    const trimmedEmail = uploadEmail.trim();
    if (!trimmedEmail) {
      toast.error("Enter the client's email.");
      return;
    }

    const expiresInDaysPayload =
      uploadExpiryOption === "keep"
        ? undefined
        : uploadExpiryOption === "none"
          ? null
          : Number(uploadExpiryOption);

    setSendingUploadEmail(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/client-intake-links/${link.id}/send-email`, {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          email: trimmedEmail,
          clientName: link.clientName ?? link.label ?? undefined,
          ...(expiresInDaysPayload !== undefined
            ? { expiresInDays: expiresInDaysPayload }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to email upload link");
      }
      toast.success(`Document upload link emailed to ${trimmedEmail}`);
      await loadMatterLinks();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Failed to email upload link",
      );
    } finally {
      setSendingUploadEmail(false);
    }
  };

  const sendInvite = async (forceNew = false) => {
    const trimmedName = label.trim();
    const trimmedEmail = clientEmail.trim();
    if (!trimmedName) {
      toast.error("Enter the client's name.");
      return;
    }
    if (!trimmedEmail) {
      toast.error("Enter the client's email.");
      return;
    }

    setCreating(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/client-intake-links", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          caseId: caseId ?? null,
          kind,
          label: trimmedName,
          clientEmail: trimmedEmail,
          expiresInDays: expiresInDays === "none" ? null : Number(expiresInDays),
          ...(forceNew ? { forceNew: true } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send intake invite");

      if (data.reusedSubmitted) {
        toast.message(
          "An intake is already submitted for this matter — reusing it for document uploads.",
        );
      } else if (data.deduplicated) {
        toast.message(
          "An active intake invite already exists for this client — reusing it.",
        );
      } else {
        toast.success("Intake invite created");
      }

      if (data.emailSent) {
        toast.success(
          data.reusedSubmitted
            ? `Document upload link emailed to ${trimmedEmail}`
            : `Invitation emailed to ${trimmedEmail}`,
        );
      } else if (data.emailError) {
        toast.warning(`Link ready, but email failed: ${data.emailError}`);
      }

      setLabel("");
      setClientEmail("");
      setKind("CLIENT");
      if (data.link?.url) {
        await navigator.clipboard.writeText(data.link.url);
        toast.message(
          data.reusedSubmitted
            ? "Upload link copied to clipboard"
            : "Intake link copied to clipboard",
        );
      }
      if (caseId) {
        await loadMatterLinks();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send intake invite");
    } finally {
      setCreating(false);
    }
  };

  const shell =
    variant === "card"
      ? "surface-card mb-6 min-w-0 p-4 sm:p-6"
      : "min-w-0 rounded-xl border border-navy-950/10 bg-paper p-4";

  const renderNewInviteForm = (forceNew: boolean) => (
    <>
      {caseId && (
        <p className="mt-3 text-xs text-ink-600">
          This intake is linked to{" "}
          <span className="font-medium text-navy-950">
            {caseTitle?.trim() || "the same matter"}
          </span>
          . You can send separate links to multiple people on the same matter — each
          person&apos;s responses are added to this case.
        </p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 space-y-1.5">
          <Label>Intake kind</Label>
          <Select
            value={kind}
            onValueChange={(v) =>
              setKind(
                v && (CLIENT_INTAKE_KINDS as readonly string[]).includes(v)
                  ? (v as ClientIntakeKindValue)
                  : "CLIENT",
              )
            }
          >
            <SelectTrigger className="w-full" aria-label="Intake kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CLIENT_INTAKE_KINDS.map((option) => (
                <SelectItem key={option} value={option}>
                  {intakeKindLabel[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-label">
            {kind === "CLIENT" ? "Client name *" : "Full name *"}
          </Label>
          <Input
            id="client-intake-label"
            required
            placeholder={kind === "CLIENT" ? "e.g. Jane Smith" : "e.g. Alex Johnson"}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-email">
            {kind === "CLIENT" ? "Client email *" : "Email *"}
          </Label>
          <Input
            id="client-intake-email"
            type="email"
            required
            placeholder={kind === "CLIENT" ? "client@example.com" : "person@example.com"}
            value={clientEmail}
            onChange={(e) => setClientEmail(e.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label>Link expires</Label>
          <Select
            value={expiresInDays}
            onValueChange={(v) => setExpiresInDays(v ?? "30")}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 days</SelectItem>
              <SelectItem value="30">30 days</SelectItem>
              <SelectItem value="90">90 days</SelectItem>
              <SelectItem value="none">No expiry</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Button
        type="button"
        className="mt-4 w-full sm:w-auto"
        disabled={creating}
        onClick={() => void sendInvite(forceNew)}
      >
        {creating ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Send className="mr-2 h-4 w-4" />
        )}
        {forceNew
          ? "Send separate intake invite"
          : kind === "CLIENT"
            ? "Send intake invite"
            : `Send ${intakeKindLabel[kind].toLowerCase()} intake invite`}
      </Button>
    </>
  );

  if (caseId && activeSubmitted) {
    return (
      <div className={shell}>
        <div className="flex items-start gap-2.5 sm:items-center">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em] text-navy-950">
                Client intake submitted
              </h2>
              <Badge variant="secondary" className="font-normal">
                Ready for document uploads
              </Badge>
              {activeSubmittedExpired && (
                <Badge variant="outline" className="border-amber-600/40 text-amber-800">
                  Link expired
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-ink-600">
              Reuse this submitted intake link to collect supporting documents instead of starting a
              second intake.
            </p>
            <Link
              href={intakesHref}
              className="mt-1.5 inline-block text-sm font-medium text-brand-700 underline"
            >
              View all intakes
            </Link>
          </div>
        </div>

        {submittedLinks.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {submittedLinks.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={item.id === activeSubmitted.id ? "default" : "outline"}
                onClick={() => setSelectedSubmittedId(item.id)}
              >
                {displayName(item)}
                {item.kind !== "CLIENT" ? ` · ${intakeKindLabel[item.kind]}` : ""}
              </Button>
            ))}
          </div>
        )}

        <div className="mt-4 rounded-xl border border-navy-950/10 bg-paper/70 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-medium text-navy-950">
                  {displayName(activeSubmitted)}
                </span>
                <Badge variant="outline" className="text-xs font-normal">
                  {intakeSourceLabel[activeSubmitted.source]}
                </Badge>
                <Badge variant="outline" className="text-xs font-normal">
                  {intakeKindLabel[activeSubmitted.kind]}
                </Badge>
              </div>
              <p className="break-words text-xs text-ink-600">
                {[activeSubmitted.clientEmail, activeSubmitted.clientPhone]
                  .filter(Boolean)
                  .join(" · ")}
                {(activeSubmitted.clientEmail || activeSubmitted.clientPhone) && " · "}
                Submitted{" "}
                {new Date(
                  activeSubmitted.completedAt ?? activeSubmitted.updatedAt,
                ).toLocaleString()}
              </p>
              <p className="truncate font-mono text-[11px] text-ink-500">
                {activeSubmitted.url}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={copyingUploadLink}
                onClick={() => void copySubmittedUploadLink(activeSubmitted)}
              >
                {copyingUploadLink ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : activeSubmittedExpired ? (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {activeSubmittedExpired ? "Renew & copy link" : "Copy upload link"}
              </Button>
              <Button type="button" size="sm" variant="ghost" asChild>
                <a href={activeSubmitted.url} target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                  Open
                </a>
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-navy-950/8 pt-4 sm:grid-cols-3">
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="reuse-intake-upload-email">
                Email upload link to client *
              </Label>
              <Input
                id="reuse-intake-upload-email"
                type="email"
                required
                placeholder="client@example.com"
                value={uploadEmail}
                onChange={(e) =>
                  setUploadEmailDraft({
                    linkId: activeSubmitted.id,
                    value: e.target.value,
                  })
                }
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label>Upload link expiry</Label>
              <Select
                value={uploadExpiryOption}
                onValueChange={(v) =>
                  setUploadExpiryDraft({
                    linkId: activeSubmitted.id,
                    value: v ?? (activeSubmittedExpired ? "30" : "keep"),
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {!activeSubmittedExpired && (
                    <SelectItem value="keep">Keep current</SelectItem>
                  )}
                  <SelectItem value="7">7 days</SelectItem>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="none">No expiry</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            type="button"
            className="mt-3 w-full sm:w-auto"
            disabled={sendingUploadEmail}
            onClick={() => void emailSubmittedUploadLink(activeSubmitted)}
          >
            {sendingUploadEmail ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Mail className="mr-2 h-4 w-4" />
            )}
            Email upload link
          </Button>
        </div>

        <div className="mt-4 border-t border-navy-950/8 pt-3">
          <button
            type="button"
            onClick={() => setShowSeparateInvite((prev) => !prev)}
            aria-expanded={showSeparateInvite}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600 transition-colors hover:text-navy-950"
          >
            {showSeparateInvite ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            )}
            Need a separate intake for another person?
          </button>
          {showSeparateInvite && renderNewInviteForm(true)}
        </div>
      </div>
    );
  }

  return (
    <div className={shell}>
      <div className="flex items-start gap-2.5 sm:items-center">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <Link2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg font-semibold tracking-[-0.02em] text-navy-950">
            Send client intake
          </h2>
          <p className="text-sm text-ink-600">
            {caseId
              ? "Email a secure intake invite linked to this matter. Choose the intake kind to send links to the client, witnesses, or anyone else on the case — no Lawstack login needed."
              : "Email an intake invite. When the client submits, Lawstack creates a new matter automatically."}
          </p>
          <Link
            href={intakesHref}
            className="mt-1.5 inline-block text-sm font-medium text-brand-700 underline"
          >
            View all intakes
          </Link>
        </div>
      </div>

      {loadingLinks && caseId ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-ink-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking existing intakes…
        </div>
      ) : (
        renderNewInviteForm(false)
      )}
    </div>
  );
}