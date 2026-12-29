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

export type OrgIntakeSettings = {
  intakeSlug: string | null;
  publicIntakeEnabled: boolean;
  publicUrl: string | null;
  voice: { enabled: boolean; phoneNumber: string | null };
};

export function OrgPublicIntakeSettings({
  initialSlug,
  initialSettings,
  canEdit = true,
}: {
  initialSlug?: string | null;
  initialSettings?: OrgIntakeSettings | null;
  canEdit?: boolean;
}) {
  const [loading, setLoading] = useState(!initialSettings);
  const [saving, setSaving] = useState(false);
  const [slugDraft, setSlugDraft] = useState(
    initialSettings?.intakeSlug ?? initialSlug ?? "",
  );
  const [settings, setSettings] = useState<OrgIntakeSettings | null>(
    initialSettings ?? null,
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/settings/org-intake", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = (await res.json()) as OrgIntakeSettings;
    setSettings(data);
    setSlugDraft(data.intakeSlug ?? "");
  }, []);

  useEffect(() => {
    if (initialSettings) return;
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [initialSettings, load]);

  const save = async () => {
    if (!canEdit) return;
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
    if (!canEdit) return;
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
        <CardTitle>Public client intake link</CardTitle>
        <CardDescription>
          One permanent URL shared across your organization for your website or
          email. Prospective clients start intake without you creating a link
          each time; per-matter links still work alongside this.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="intake-slug">Firm URL slug</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="shrink-0 text-sm text-muted-foreground">/start/</span>
            <Input
              id="intake-slug"
              value={slugDraft}
              onChange={(e) => setSlugDraft(e.target.value)}
              placeholder="smith-associates"
              className="font-mono"
              autoComplete="off"
              disabled={!canEdit || saving}
            />
          </div>
          {previewPath && (
            <p className="text-xs text-muted-foreground">
              Preview path: <span className="break-all font-mono">{previewPath}</span>
            </p>
          )}
          {canEdit ? (
            <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => void save()}>
              {saving && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
              Save slug
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Only organization owners and admins can edit the public intake URL.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3.5 py-3 sm:px-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Public intake enabled</p>
            <p className="text-xs text-muted-foreground">
              When off, your /start/ link returns not found.
            </p>
          </div>
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 rounded border-border"
            checked={settings.publicIntakeEnabled}
            disabled={!canEdit || saving || !settings.intakeSlug}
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
                Voice: clients who use <span className="font-medium">Talk</span> on the intake page or
                call{" "}
                <a className="font-medium text-navy-950" href={`tel:${settings.voice.phoneNumber}`}>
                  {settings.voice.phoneNumber}
                </a>{" "}
                receive a unique PIN on their session (same as per-matter links). Post the phone number on
                your site with your intake URL.
              </p>
            )}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Review submissions in{" "}
          <Link href="/dashboard/intake" className="font-medium underline">
            Client intakes
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
}