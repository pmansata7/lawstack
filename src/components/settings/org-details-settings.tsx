"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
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
import {
  MAX_ORG_NAME_LENGTH,
  MAX_ORG_WEBSITE_LENGTH,
  ORG_TYPE_OPTIONS,
  parseOrganizationDetailsPatch,
  type OrganizationTypeValue,
} from "@/lib/settings/organization-details";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";

export interface OrgDetailsSettingsProps {
  initialName: string;
  initialType: OrganizationTypeValue;
  initialWebsite: string | null;
  memberCount: number;
  canEdit: boolean;
}

export function OrgDetailsSettings({
  initialName,
  initialType,
  initialWebsite,
  memberCount,
  canEdit,
}: OrgDetailsSettingsProps) {
  const router = useRouter();
  const [saved, setSaved] = useState({
    name: initialName,
    type: initialType,
    website: initialWebsite ?? "",
  });
  const [name, setName] = useState(initialName);
  const [type, setType] = useState<OrganizationTypeValue>(initialType);
  const [website, setWebsite] = useState(initialWebsite ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty =
    name.trim() !== saved.name ||
    type !== saved.type ||
    website.trim() !== saved.website;

  const selectedTypeLabel =
    ORG_TYPE_OPTIONS.find((option) => option.value === type)?.label ??
    formatOrgTypeLabel(type);

  const handleReset = () => {
    setName(saved.name);
    setType(saved.type);
    setWebsite(saved.website);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit || saving || !isDirty) return;

    const payload = {
      name,
      type,
      website: website.trim() || null,
    };

    const validated = parseOrganizationDetailsPatch(payload);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/settings/organization", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify(validated.data),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data.error === "string"
            ? data.error
            : "Could not save organization details.";
        setError(message);
        toast.error(message);
        return;
      }

      const updated = data.organization as {
        name: string;
        type: OrganizationTypeValue;
        website: string | null;
      };

      const nextSaved = {
        name: updated.name,
        type: updated.type,
        website: updated.website ?? "",
      };
      setSaved(nextSaved);
      setName(nextSaved.name);
      setType(nextSaved.type);
      setWebsite(nextSaved.website);
      toast.success("Organization details saved");
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not save organization details.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organization</CardTitle>
        <CardDescription>Your organization details</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {canEdit ? (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="org-name">Name</Label>
              <Input
                id="org-name"
                name="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={MAX_ORG_NAME_LENGTH}
                placeholder="Smith & Associates"
                autoComplete="organization"
                required
                disabled={saving}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="org-type">Type</Label>
              <Select
                value={type}
                onValueChange={(value: string | null) => {
                  if (
                    value === "LAW_FIRM" ||
                    value === "IN_HOUSE" ||
                    value === "COURT"
                  ) {
                    setType(value);
                    if (error) setError(null);
                  }
                }}
                disabled={saving}
              >
                <SelectTrigger
                  id="org-type"
                  className="h-10 w-full rounded-xl border-navy-950/10 bg-white"
                >
                  <SelectValue placeholder="Select organization type">
                    {selectedTypeLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ORG_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="org-website">Website</Label>
                <span className="text-xs text-muted-foreground">Optional</span>
              </div>
              <Input
                id="org-website"
                name="website"
                type="text"
                inputMode="url"
                value={website}
                onChange={(e) => {
                  setWebsite(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={MAX_ORG_WEBSITE_LENGTH}
                placeholder="https://yourfirm.com"
                autoComplete="url"
                disabled={saving}
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={saving || !isDirty || !name.trim()}
              >
                {saving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                Save changes
              </Button>
              {isDirty && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={handleReset}
                >
                  Reset
                </Button>
              )}
            </div>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">Name</span>
              <span className="min-w-0 break-words text-right font-medium">
                {saved.name}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="shrink-0 text-muted-foreground">Type</span>
              <Badge variant="secondary">{formatOrgTypeLabel(saved.type)}</Badge>
            </div>
            {saved.website && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="shrink-0 text-muted-foreground">Website</span>
                <a
                  href={saved.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 break-all text-right font-medium underline underline-offset-4"
                >
                  {saved.website}
                </a>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Only organization owners and admins can edit organization details.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-sm">
          <span className="shrink-0 text-muted-foreground">Members</span>
          <div className="flex items-center gap-3">
            <span className="font-medium tabular-nums">{memberCount}</span>
            <Link
              href="/settings/team"
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              {canEdit ? "Manage team" : "View team"}
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
