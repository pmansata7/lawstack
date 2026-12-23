import { FirmTemplatesForm } from "@/components/settings/firm-templates-form";

export default function TemplatesSettingsPage() {
  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <p className="section-kicker">Configure</p>
      <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
        Firm templates
      </h1>
      <p className="mt-1.5 text-[14.5px] text-ink-600">
        Approved caption, boilerplate, and section structure used during drafting.
      </p>
      <div className="mt-8 max-w-2xl">
        <FirmTemplatesForm />
      </div>
    </div>
  );
}
