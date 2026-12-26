"use client";

import { useCallback, useEffect, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Copy, Link2, Loader2, Ban, Phone, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import type { ClientIntakeLinkStatus } from "@prisma/client";

type LinkRow = {
  id: string;
  token: string;
  url: string;
  label: string | null;
  status: ClientIntakeLinkStatus;
  expiresAt: string | null;
  revokedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  voicePin?: string | null;
};

type VoiceSharing = {
  enabled: boolean;
  phoneNumber: string | null;
};

const statusLabel: Record<ClientIntakeLinkStatus, string> = {
  PENDING: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Submitted",
};

export function ClientIntakeSharePanel({
  caseId,
  variant = "card",
}: {
  caseId?: string;
  variant?: "card" | "inline";
}) {
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<string>("30");
  const [emailingLinkId, setEmailingLinkId] = useState<string | null>(null);
  const [rowEmailValue, setRowEmailValue] = useState("");
  const [sendingRowEmail, setSendingRowEmail] = useState(false);
  const [voiceSharing, setVoiceSharing] = useState<VoiceSharing>({
    enabled: false,
    phoneNumber: null,
  });

  const loadLinks = useCallback(async () => {
    const headers = await getAuthFetchHeaders();
    const qs = caseId
      ? `?caseId=${encodeURIComponent(caseId)}`
      : "?unassigned=true";
    const res = await fetch(`/api/client-intake-links${qs}`, {
      credentials: "same-origin",
      headers,
    });
    if (!res.ok) return;
    const data = await res.json();
    setLinks(data.links ?? []);
    setVoiceSharing({
      enabled: Boolean(data.voice?.enabled),
      phoneNumber: data.voice?.phoneNumber ?? null,
    });
  }, [caseId]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadLinks();
      setLoading(false);
    })();
  }, [loadLinks]);

  const createLink = async () => {
    setCreating(true);
    try {
      const headers = await getAuthFetchHeaders();
      const trimmedEmail = clientEmail.trim();
      const res = await fetch("/api/client-intake-links", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          caseId: caseId ?? null,
          label: label.trim() || null,
          clientEmail: trimmedEmail || null,
          expiresInDays: expiresInDays === "none" ? null : Number(expiresInDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create link");

      if (trimmedEmail && data.emailSent) {
        toast.success(`Intake link created and emailed to ${trimmedEmail}`);
      } else if (trimmedEmail && data.emailError) {
        toast.warning(`Link created, but email failed: ${data.emailError}`);
      } else {
        toast.success("Client intake link created");
      }

      setLabel("");
      setClientEmail("");
      await loadLinks();
      if (data.link?.url) {
        await navigator.clipboard.writeText(data.link.url);
        toast.message("Link copied to clipboard");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create link");
    } finally {
      setCreating(false);
    }
  };

  const sendEmailForExistingLink = async (link: LinkRow) => {
    const targetEmail = rowEmailValue.trim();
    if (!targetEmail) {
      toast.error("Enter a client email address.");
      return;
    }
    setSendingRowEmail(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/client-intake-links/${link.id}/send-email`, {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          email: targetEmail,
          clientName: link.label,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not send email");
      toast.success(`Intake invitation emailed to ${targetEmail}`);
      setEmailingLinkId(null);
      setRowEmailValue("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send email");
    } finally {
      setSendingRowEmail(false);
    }
  };

  const revokeLink = async (linkId: string) => {
    const headers = await getAuthFetchHeaders();
    const res = await fetch(`/api/client-intake-links/${linkId}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers,
      body: JSON.stringify({ revoke: true }),
    });
    if (!res.ok) {
      toast.error("Could not revoke link");
      return;
    }
    toast.message("Link revoked");
    await loadLinks();
  };

  const copyUrl = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.message("Copied");
  };

  const shell =
    variant === "card"
      ? "surface-card mb-6 min-w-0 p-4 sm:p-6"
      : "min-w-0 rounded-xl border border-navy-950/10 bg-[#faf8f4] p-4";

  return (
    <div className={shell}>
      <div className="flex items-start gap-2.5 sm:items-center">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <Link2 className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="font-heading text-lg font-semibold tracking-[-0.02em] text-navy-950">
            Client intake link
          </h2>
          <p className="text-sm text-ink-600">
            {caseId
              ? "Send a secure link so your client can complete facts without a Lawstack login."
              : "Create a link that opens a new matter when the client finishes intake."}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-label">Client name (optional)</Label>
          <Input
            id="client-intake-label"
            placeholder="e.g. Jane Smith"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-email">Client email (optional)</Label>
          <Input
            id="client-intake-email"
            type="email"
            placeholder="client@example.com"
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
        onClick={() => void createLink()}
      >
        {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {clientEmail.trim() ? "Create & email link" : "Create link"}
      </Button>

      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-ink-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading links…
        </div>
      ) : links.length > 0 ? (
        <ul className="mt-6 divide-y divide-navy-950/8 rounded-xl border border-navy-950/10 bg-white">
          {links.slice(0, caseId ? 5 : 3).map((link) => {
            const isActive = !link.revokedAt && link.status !== "COMPLETED";
            const isEmailingThis = emailingLinkId === link.id;
            return (
              <li key={link.id} className="px-3.5 py-3 sm:px-4">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-navy-950">
                        {link.label || "Client link"}
                      </span>
                      <Badge variant="secondary" className="font-normal">
                        {link.revokedAt ? "Revoked" : statusLabel[link.status]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-xs text-ink-500">
                      {link.url}
                    </p>
                    {voiceSharing.enabled && voiceSharing.phoneNumber && link.voicePin && (
                      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>
                          Phone intake:{" "}
                          <a
                            className="font-medium text-navy-950"
                            href={`tel:${voiceSharing.phoneNumber}`}
                          >
                            {voiceSharing.phoneNumber}
                          </a>{" "}
                          · code{" "}
                          <span className="font-mono font-medium text-navy-950">
                            {link.voicePin}
                          </span>
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {isActive && (
                      <Button
                        type="button"
                        size="sm"
                        variant={isEmailingThis ? "default" : "outline"}
                        onClick={() => {
                          if (isEmailingThis) {
                            setEmailingLinkId(null);
                            setRowEmailValue("");
                          } else {
                            setEmailingLinkId(link.id);
                            setRowEmailValue("");
                          }
                        }}
                      >
                        <Mail className="mr-1.5 h-3.5 w-3.5" />
                        Email
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(link.revokedAt)}
                      onClick={() => void copyUrl(link.url)}
                    >
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy
                    </Button>
                    {isActive && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void revokeLink(link.id)}
                      >
                        <Ban className="mr-1.5 h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>

                {isEmailingThis && (
                  <form
                    className="mt-3 flex flex-col gap-2 rounded-xl bg-surface/80 p-3 sm:flex-row sm:items-center"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendEmailForExistingLink(link);
                    }}
                  >
                    <Input
                      type="email"
                      required
                      placeholder="client@example.com"
                      value={rowEmailValue}
                      onChange={(e) => setRowEmailValue(e.target.value)}
                      className="h-10 bg-white sm:h-9"
                    />
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={sendingRowEmail}
                      >
                        {sendingRowEmail ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Send invite
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEmailingLinkId(null);
                          setRowEmailValue("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-ink-600">No links yet.</p>
      )}
    </div>
  );
}