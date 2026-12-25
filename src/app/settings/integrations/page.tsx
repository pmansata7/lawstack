import { getSession } from "@/lib/auth/session";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";

export default async function IntegrationsSettingsPage() {
  const session = await getSession();

  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <p className="section-kicker">Configure</p>
      <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
        Integrations
      </h1>
      <p className="mt-1.5 text-[14.5px] text-ink-600">
        Transcripts, practice management, and export connectors.
      </p>
      <div className="mt-8 max-w-2xl">
        <IntegrationsPanel isSuperAdmin={Boolean(session?.isSuperAdmin)} />
      </div>
    </div>
  );
}
