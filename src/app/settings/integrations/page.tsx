import { getSession } from "@/lib/auth/session";
import { getUserGranolaStatus } from "@/lib/integrations/granola-user-key";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";
import { ScopeBadge } from "@/components/settings/scope-badge";

export default async function IntegrationsSettingsPage() {
  const session = await getSession();
  const granolaStatus = session
    ? await getUserGranolaStatus(session.id)
    : { configured: false, updatedAt: null };

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <p className="section-kicker">Your account</p>
        <ScopeBadge scope="user" detail={session?.email ?? null} />
      </div>
      <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
        Integrations
      </h1>
      <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
        Personal transcript connectors and per-matter export tools. Credentials
        saved here belong only to your login and are never shared with other
        members of your organization.
      </p>
      <div className="mt-6 max-w-2xl sm:mt-8">
        <IntegrationsPanel
          initialGranolaConfigured={granolaStatus.configured}
          initialGranolaUpdatedAt={granolaStatus.updatedAt}
          userEmail={session?.email ?? null}
        />
      </div>
    </div>
  );
}
