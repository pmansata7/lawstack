"use client";

import { useState } from "react";
import Link from "next/link";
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
import { Link2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

export function ClientIntakeSharePanel({
  caseId,
  variant = "card",
}: {
  caseId?: string;
  variant?: "card" | "inline";
}) {
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<string>("30");

  const intakesHref = caseId
    ? `/dashboard/intake?caseId=${encodeURIComponent(caseId)}`
    : "/dashboard/intake";

  const sendInvite = async () => {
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
          label: trimmedName,
          clientEmail: trimmedEmail,
          expiresInDays: expiresInDays === "none" ? null : Number(expiresInDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send intake invite");

      if (data.deduplicated) {
        toast.message("An active intake invite already exists for this client — reusing it.");
      } else {
        toast.success("Intake invite created");
      }

      if (data.emailSent) {
        toast.success(`Invitation emailed to ${trimmedEmail}`);
      } else if (data.emailError) {
        toast.warning(`Invite ready, but email failed: ${data.emailError}`);
      }

      setLabel("");
      setClientEmail("");
      if (data.link?.url) {
        await navigator.clipboard.writeText(data.link.url);
        toast.message("Intake link copied to clipboard");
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
      : "min-w-0 rounded-xl border border-navy-950/10 bg-[#faf8f4] p-4";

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
              ? "Email a secure intake invite for this matter. The client does not need a Lawstack login."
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

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-label">Client name *</Label>
          <Input
            id="client-intake-label"
            required
            placeholder="e.g. Jane Smith"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="client-intake-email">Client email *</Label>
          <Input
            id="client-intake-email"
            type="email"
            required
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
        onClick={() => void sendInvite()}
      >
        {creating ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Send className="mr-2 h-4 w-4" />
        )}
        Send intake invite
      </Button>
    </div>
  );
}