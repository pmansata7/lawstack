"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { firmIntakePublicPath } from "@/lib/client-intake/firm-intake-url";

type OrgIntakeSettings = {
  intakeSlug: string | null;
  publicIntakeEnabled: boolean;
  publicUrl: string | null;
  aiConfigured: boolean;
  voice: {
    enabled: boolean;
    phoneNumber: string | null;
    hasAccountSid: boolean;
    hasAuthToken: boolean;
  };
};

export function OrgPublicIntakeSettings({ initialSlug }: { initialSlug: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [slugDraft, setSlugDraft] = useState(initialSlug ?? "");
  const [twilioSid, setTwilioSid] = useState("");
  const [twilioToken, setTwilioToken] = useState("");
  const [twilioPhone, setTwilioPhone] = useState("");
  const [settings, setSettings] = useState<OrgIntakeSettings | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/settings/org-intake", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = (await res.json()) as OrgIntakeSettings;
    setSettings(data);
    setSlugDraft(data.intakeSlug ?? "");
    setTwilioPhone(data.voice.phoneNumber ?? "");
  }, []);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/org-intake", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intakeSlug: slugDraft.trim() || null,
          publicIntakeEnabled: settings?.publicIntakeEnabled ?? false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save");
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              intakeSlug: data.intakeSlug,
              publicUrl: data.publicUrl,
            }
          : null,
      );
      toast.success("Public intake settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (enabled: boolean) => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/org-intake", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIntakeEnabled: enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not update");
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              publicIntakeEnabled: data.publicIntakeEnabled,
              publicUrl: data.publicUrl,
            }
          : null,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const copyUrl = async () => {
    if (!settings?.publicUrl) return;
    await navigator.clipboard.writeText(settings.publicUrl);
    toast.success("Link copied");
  };

  const saveTwilio = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/org-intake", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          twilioAccountSid: twilioSid.trim() || undefined,
          twilioAuthToken: twilioToken.trim() || undefined,
          twilioPhoneNumber: twilioPhone.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save");
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              voice: data.voice,
            }
          : null,
      );
      setTwilioSid("");
      setTwilioToken("");
      toast.success("Phone intake settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const previewPath = slugDraft.trim() ? firmIntakePublicPath(slugDraft.trim()) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Client intake link</CardTitle>
        <CardDescription>
          One permanent URL for your website or email. Clients start intake without you creating a link
          each time. Per-matter links from matters still work alongside this.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!settings.aiConfigured && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Add your firm&apos;s AI provider in{" "}
            <Link href="/settings/ai" className="font-medium underline">
              Settings → AI
            </Link>{" "}
            before clients can complete intake (browser or Talk). OpenAI is required for spoken
            replies in Talk.
          </p>
        )}

        <div className="space-y-2">
          <Label htmlFor="intake-slug">Firm URL slug</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-sm text-muted-foreground shrink-0">/start/</span>
            <Input
              id="intake-slug"
              value={slugDraft}
              onChange={(e) => setSlugDraft(e.target.value)}
              placeholder="smith-associates"
              className="font-mono text-sm"
              autoComplete="off"
            />
          </div>
          {previewPath && (
            <p className="text-xs text-muted-foreground">
              Preview path: <span className="font-mono">{previewPath}</span>
            </p>
          )}
          <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => void save()}>
            {saving && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
            Save slug
          </Button>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
          <div>
            <p className="text-sm font-medium">Public intake enabled</p>
            <p className="text-xs text-muted-foreground">
              When off, your /start/ link returns not found.
            </p>
          </div>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-border"
            checked={settings.publicIntakeEnabled}
            disabled={saving || !settings.intakeSlug}
            onChange={(e) => void toggleEnabled(e.target.checked)}
            aria-label="Public intake enabled"
          />
        </div>

        {settings.publicUrl && settings.publicIntakeEnabled && (
          <div className="space-y-3 rounded-lg bg-muted/50 p-4">
            <p className="text-sm font-medium">Permanent intake URL</p>
            <p className="break-all font-mono text-xs text-ink-800">{settings.publicUrl}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => void copyUrl()}>
                <Copy className="mr-2 h-3.5 w-3.5" />
                Copy link
              </Button>
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href={firmIntakePublicPath(settings.intakeSlug!)} target="_blank" rel="noopener">
                  <ExternalLink className="mr-2 h-3.5 w-3.5" />
                  Open
                </Link>
              </Button>
            </div>
            {settings.voice.enabled && settings.voice.phoneNumber && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                Phone intake: clients call{" "}
                <a className="font-medium text-navy-950" href={`tel:${settings.voice.phoneNumber}`}>
                  {settings.voice.phoneNumber}
                </a>{" "}
                and enter the PIN shown on their intake session.
              </p>
            )}
          </div>
        )}

        <div className="space-y-4 rounded-lg border border-border px-4 py-4">
          <div>
            <p className="text-sm font-medium">Phone intake (optional)</p>
            <p className="text-xs text-muted-foreground">
              Use your firm&apos;s Twilio number and credentials. Lawstack does not provide a shared
              phone line.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="twilio-phone">Twilio phone number (E.164)</Label>
              <Input
                id="twilio-phone"
                value={twilioPhone}
                onChange={(e) => setTwilioPhone(e.target.value)}
                placeholder={settings.voice.phoneNumber ?? "+15551234567"}
                className="font-mono text-sm"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="twilio-sid">Account SID</Label>
              <Input
                id="twilio-sid"
                value={twilioSid}
                onChange={(e) => setTwilioSid(e.target.value)}
                placeholder={settings.voice.hasAccountSid ? "Saved — enter to replace" : "AC…"}
                className="font-mono text-sm"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="twilio-token">Auth token</Label>
              <Input
                id="twilio-token"
                type="password"
                value={twilioToken}
                onChange={(e) => setTwilioToken(e.target.value)}
                placeholder={settings.voice.hasAuthToken ? "Saved — enter to replace" : "••••"}
                className="font-mono text-sm"
                autoComplete="off"
              />
            </div>
          </div>
          <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => void saveTwilio()}>
            {saving && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
            Save phone settings
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Review submissions in{" "}
          <Link href="/dashboard/intake" className="font-medium underline">
            Client intake inbox
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
}