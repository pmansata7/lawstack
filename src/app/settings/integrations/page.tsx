import { getSession } from "@/lib/auth/session";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";

export default async function IntegrationsSettingsPage() {
  const session = await getSession();

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <p className="section-kicker">Configure</p>
      <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
        Integrations
      </h1>
      <p className="mt-1.5 text-[14px] text-ink-600 sm:text-[14.5px]">
        Transcripts, practice management, and export connectors.
      </p>
      <div className="mt-6 max-w-2xl sm:mt-8">
        <IntegrationsPanel isSuperAdmin={Boolean(session?.isSuperAdmin)} />
      </div>
    </div>
  );
}
