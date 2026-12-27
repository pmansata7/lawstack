import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { loadOrgAnalyticsSummary } from "@/lib/analytics/org-summary";
import { AnalyticsDashboard } from "@/components/settings/analytics-dashboard";
import { ScopeBadge } from "@/components/settings/scope-badge";

export default async function AnalyticsSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const summary = await loadOrgAnalyticsSummary(session.orgId);

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <p className="section-kicker">Organization</p>
        <ScopeBadge scope="organization" detail={session?.orgName ?? null} />
      </div>
      <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
        Organization analytics
      </h1>
      <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
        Activity metrics for {session?.orgName ?? "your organization"} over the
        last 30 days.
      </p>
      <div className="mt-6 sm:mt-8">
        <AnalyticsDashboard initialSummary={summary} />
      </div>
    </div>
  );
}
