import { getSession } from "@/lib/auth/session";
import { canManageOrganization } from "@/lib/auth/roles";
import { FirmTemplatesForm } from "@/components/settings/firm-templates-form";
import { ScopeBadge } from "@/components/settings/scope-badge";

export default async function TemplatesSettingsPage() {
  const session = await getSession();
  const canEdit = canManageOrganization(session);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <p className="section-kicker">Organization</p>
        <ScopeBadge scope="organization" detail={session?.orgName ?? null} />
      </div>
      <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">
        Firm templates
      </h1>
      <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
        Approved caption, boilerplate, and section structure shared across all
        matters and drafts in {session?.orgName ?? "your organization"}.
      </p>
      <div className="mt-6 max-w-2xl sm:mt-8">
        <FirmTemplatesForm canEdit={canEdit} />
      </div>
    </div>
  );
}
