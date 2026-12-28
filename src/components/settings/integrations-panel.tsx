"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Save,
  Trash2,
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
import { ScopeBadge } from "@/components/settings/scope-badge";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

interface IntegrationsPanelProps {
  initialGranolaConfigured?: boolean;
  initialGranolaUpdatedAt?: string | null;
  userEmail?: string | null;
}

export function IntegrationsPanel({
  initialGranolaConfigured,
  initialGranolaUpdatedAt,
  userEmail = null,
}: IntegrationsPanelProps) {
  const router = useRouter();
  const fetchInitialStatus =
    initialGranolaConfigured === undefined &&
    initialGranolaUpdatedAt === undefined;
  const [configured, setConfigured] = useState(
    initialGranolaConfigured ?? false,
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initialGranolaUpdatedAt ?? null,
  );
  const [loadingInitial, setLoadingInitial] = useState(fetchInitialStatus);
  const [granolaApiKey, setGranolaApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!fetchInitialStatus) return;
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/settings/integrations/granola", {
          credentials: "same-origin",
          headers,
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          configured?: boolean;
          updatedAt?: string | null;
        };
        if (cancelled) return;
        setConfigured(Boolean(json.configured));
        setUpdatedAt(
          typeof json.updatedAt === "string" ? json.updatedAt : null,
        );
      } finally {
        if (!cancelled) setLoadingInitial(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchInitialStatus]);

  const handleSave = async () => {
    const trimmed = granolaApiKey.trim();
    if (!trimmed) {
      toast.error("Paste your personal Granola API key first.");
      return;
    }

    setSaving(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/settings/integrations/granola", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ apiKey: trimmed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to save Granola API key");
      }

      setConfigured(Boolean(json.configured));
      setUpdatedAt(typeof json.updatedAt === "string" ? json.updatedAt : null);
      setGranolaApiKey("");
      setShowKey(false);
      toast.success("Personal Granola API key saved");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save Granola API key",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/settings/integrations/granola", {
        method: "DELETE",
        credentials: "same-origin",
        headers,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to remove Granola API key");
      }

      setConfigured(false);
      setUpdatedAt(typeof json.updatedAt === "string" ? json.updatedAt : null);
      setGranolaApiKey("");
      setShowKey(false);
      toast.success("Granola API key removed");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to remove Granola API key",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-ink-500">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <span className="text-[14px]">Loading integrations…</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 shrink-0 text-primary" />
                Granola
              </CardTitle>
              <ScopeBadge scope="user" label="Personal · Only you" />
            </div>
            <Badge
              variant={configured ? "secondary" : "outline"}
              className={
                configured
                  ? "bg-success-500/12 text-success-500"
                  : "text-ink-500"
              }
            >
              {configured ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  Connected
                </span>
              ) : (
                "Not connected"
              )}
            </Badge>
          </div>
          <CardDescription>
            Connect your own Granola account to browse and import your meeting
            transcripts into matters under{" "}
            <span className="font-medium text-foreground">
              Facts &amp; Evidence → Transcripts
            </span>
            . Your key is private to{" "}
            <span className="font-medium text-foreground">
              {userEmail ?? "your account"}
            </span>
            , write-only, and never shared with other organization members.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="user-granola-api-key">
                Personal Granola API Key{" "}
                {configured && (
                  <span className="text-xs font-normal text-success-500">
                    (saved — enter a new key to replace)
                  </span>
                )}
              </Label>
              {configured && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={saving}
                  onClick={() => void handleRemove()}
                  className="text-xs text-destructive hover:text-destructive"
                >
                  <Trash2 className="mr-1 h-3 w-3" />
                  Remove key
                </Button>
              )}
            </div>

            <div className="flex gap-2">
              <Input
                id="user-granola-api-key"
                type={showKey ? "text" : "password"}
                placeholder={configured ? "••••••••••••" : "grn_..."}
                value={granolaApiKey}
                onChange={(e) => setGranolaApiKey(e.target.value)}
                disabled={saving}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label={showKey ? "Hide API key" : "Show API key"}
                onClick={() => setShowKey((prev) => !prev)}
                disabled={saving}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Find this in{" "}
              <span className="font-medium">
                Granola → Settings → Connectors → API keys
              </span>
              . You can also upload exported Granola JSON files directly inside
              any matter without saving a key.
            </p>
            {configured && updatedAt && (
              <p className="text-xs text-muted-foreground">
                Last updated {new Date(updatedAt).toLocaleString()}
              </p>
            )}
          </div>

          <Button
            type="button"
            className="h-10 w-full sm:h-9 sm:w-auto"
            onClick={() => void handleSave()}
            disabled={saving || !granolaApiKey.trim()}
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {configured ? "Update Granola Key" : "Save Granola Key"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Clio &amp; MyCase</CardTitle>
            <ScopeBadge scope="matter" label="Per matter · Preview only" />
          </div>
          <CardDescription>
            No workspace credentials or OAuth connection required yet.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          OAuth connectors are not live yet. Inside any matter under{" "}
          <span className="font-medium text-foreground">Review &amp; File</span>
          , use{" "}
          <span className="font-medium text-foreground">
            Push to Clio / MyCase
          </span>{" "}
          to preview the export payload Lawstack will send once connected.
        </CardContent>
      </Card>
    </div>
  );
}
