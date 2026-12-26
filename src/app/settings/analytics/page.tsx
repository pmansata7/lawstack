import { getSession } from "@/lib/auth/session";
import { AnalyticsDashboard } from "@/components/settings/analytics-dashboard";

export default async function AnalyticsSettingsPage() {
  const session = await getSession();

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <p className="section-kicker">Configure</p>
      <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
        Workspace analytics
      </h1>
      <p className="mt-1.5 text-[14px] text-ink-600 sm:text-[14.5px]">
        Onboarding and activation metrics for the last 30 days.
      </p>
      <div className="mt-6 sm:mt-8">
        <AnalyticsDashboard isSuperAdmin={Boolean(session?.isSuperAdmin)} />
      </div>
    </div>
  );
}
