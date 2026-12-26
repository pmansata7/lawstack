import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getCaseForOrganization } from "@/lib/cases/get-case-for-org";
import { CaseNavWithWorkflow } from "@/components/cases/case-nav-workflow";
import { CaseChatPanel } from "@/components/cases/case-chat-panel";
import { MobileCaseStepNav } from "@/components/cases/mobile-case-step-nav";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default async function CaseLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;

  let caseData;
  try {
    caseData = await getCaseForOrganization(id, session.orgId, {
      _count: {
        select: {
          claims: true,
          facts: true,
          evidence: true,
          analyses: true,
          drafts: true,
        },
      },
    });
  } catch (error) {
    console.error("Case layout load error:", error);
    throw error;
  }

  if (!caseData) redirect("/dashboard");

  return (
    <div className="flex h-dvh flex-col overflow-x-clip bg-paper">
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-navy-950/[0.06] bg-surface/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:px-4 lg:hidden">
        <Logo href="/dashboard" showWordmark={false} className="shrink-0" />
        <p className="min-w-0 flex-1 truncate text-center font-heading text-[13.5px] font-semibold text-navy-950">
          {caseData.title}
        </p>
        <Link
          href="/dashboard"
          className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-ink-700 shadow-2xs ring-1 ring-navy-950/[0.06] hover:text-navy-950"
        >
          Matters
        </Link>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="hidden lg:flex">
          <CaseNavWithWorkflow
            caseId={id}
            caseTitle={caseData.title}
            claimCount={caseData._count.claims}
            factsCount={caseData._count.facts}
            evidenceCount={caseData._count.evidence}
            analysesCount={caseData._count.analyses}
            draftsCount={caseData._count.drafts}
            caseStatus={caseData.status}
          />
        </div>

        <div className="flex min-h-0 min-w-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto bg-paper">
            {children}
          </main>
          <CaseChatPanel caseId={id} />
        </div>
      </div>

      <div className="shrink-0 border-t border-navy-950/[0.06] bg-surface/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <MobileCaseStepNav caseId={id} />
      </div>
    </div>
  );
}
