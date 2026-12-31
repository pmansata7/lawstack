"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Plug,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { invalidateDashboardHomeCache } from "@/components/dashboard/dashboard-home-view";
import { invalidateMattersDirectoryCache } from "@/components/dashboard/matters-directory-view";
import { invalidateWorkspaceOrgMetrics } from "@/components/dashboard/use-workspace-org-metrics";
import { invalidateOrgMembersCache } from "@/components/settings/org-member-email-picker";

interface AccountPreferencesCardProps {
  initialChecklistDismissed: boolean;
  onboardingCompleted: boolean;
  granolaConfigured: boolean;
}

export function AccountPreferencesCard({
  initialChecklistDismissed,
  onboardingCompleted,
  granolaConfigured,
}: AccountPreferencesCardProps) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(initialChecklistDismissed);
  const [saving, setSaving] = useState(false);

  const toggleChecklist = async () => {
    setSaving(true);
    const nextDismissed = !dismissed;
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/onboarding", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ dismiss: nextDismissed }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? "Could not update preference");
      }
      setDismissed(nextDismissed);
      invalidateDashboardHomeCache();
      toast.success(
        nextDismissed
          ? "Getting started checklist hidden on Home"
          : "Getting started checklist will show on Home",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update preference",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    invalidateDashboardHomeCache(undefined, { notify: false });
    invalidateMattersDirectoryCache({ notify: false });
    invalidateWorkspaceOrgMetrics(undefined, { notify: false });
    invalidateOrgMembersCache();
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Personal preferences</CardTitle>
          <CardDescription>
            Preferences saved here only affect your login — never other members
            of your organization.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex flex-col gap-3 rounded-xl bg-surface/75 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium text-navy-950">
                Home getting-started checklist
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                {onboardingCompleted
                  ? "All setup steps are already complete for your workspace."
                  : dismissed
                    ? "Hidden on your Home screen. Re-enable anytime if you want to see remaining setup steps."
                    : "Visible on your Home screen until setup steps are complete or you hide it."}
              </p>
            </div>
            {onboardingCompleted ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success-500/12 px-2.5 py-1 text-xs font-semibold text-success-500">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Completed
              </span>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void toggleChecklist()}
                className="h-9 w-full shrink-0 sm:w-auto"
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : dismissed ? (
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                )}
                {dismissed ? "Show checklist" : "Hide checklist"}
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl bg-surface/75 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-medium text-navy-950">
                <Plug className="h-3.5 w-3.5 text-ink-400" />
                Personal Granola API key
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                {granolaConfigured
                  ? "Connected to your personal Granola account for transcript imports."
                  : "Not connected yet. Connect your personal key to browse and import your Granola notes."}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              asChild
              className="h-9 w-full shrink-0 sm:w-auto"
            >
              <Link href="/settings/integrations">Manage integrations</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Manage your login credentials and active session.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            size="sm"
            variant="outline"
            asChild
            className="h-10 w-full sm:h-9 sm:w-auto"
          >
            <Link href="/auth/update-password">
              <KeyRound className="mr-1.5 h-3.5 w-3.5" />
              Update password
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void handleSignOut()}
            className="h-10 w-full text-ink-600 hover:text-navy-950 sm:h-9 sm:w-auto"
          >
            <LogOut className="mr-1.5 h-3.5 w-3.5" />
            Sign out
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
