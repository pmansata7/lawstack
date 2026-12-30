import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isSuperAdminSession, SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { getEmailConfigStatus } from "@/lib/email/config";
import {
  EMAIL_TEMPLATE_CATALOG,
  renderSampleEmail,
} from "@/lib/email/templates";
import { renderSupabaseStaticTemplate } from "@/lib/email/supabase-hook";
import {
  AdminEmailsPanel,
  type PreviewEmailRecord,
} from "@/components/admin/admin-emails-panel";

export const metadata: Metadata = {
  title: "Email Studio — Admin — Lawstack",
  description:
    "Preview and test all Lawstack branded Resend auth and transactional emails.",
};

export const dynamic = "force-dynamic";

export default async function AdminEmailsPage() {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(`${SUPER_ADMIN_PATH}/emails`)}`);
  }
  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  const configStatus = await getEmailConfigStatus();

  const previews: PreviewEmailRecord[] = EMAIL_TEMPLATE_CATALOG.map((meta) => {
    const sample = renderSampleEmail(meta.id, configStatus.siteUrl, session.email);
    const supabaseStaticHtml = meta.supabaseTemplateKey
      ? renderSupabaseStaticTemplate(meta.supabaseTemplateKey, "{{ .SiteURL }}").html
      : undefined;

    return {
      meta,
      subject: sample.subject,
      previewText: sample.previewText,
      html: sample.html,
      text: sample.text,
      supabaseStaticHtml,
    };
  });

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <AdminEmailsPanel
        configStatus={configStatus}
        superAdminEmail={session.email}
        previews={previews}
      />
    </div>
  );
}
