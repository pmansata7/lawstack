import { redirect } from "next/navigation";
import type { CaseAccessSession } from "@/lib/cases/case-access";
import { getCaseShellForSession } from "@/lib/cases/get-case-for-org";
import { formatCaseCaptionTitle } from "@/lib/legal/case-caption";
import { CaseNavWithWorkflow } from "@/components/cases/case-nav-workflow";

async function loadCaseShellOrRedirect(
  session: CaseAccessSession,
  caseId: string,
) {
  try {
    const caseData = await getCaseShellForSession(session, caseId);
    if (!caseData) {
      redirect("/dashboard");
    }
    return caseData;
  } catch (error) {
    console.error("Case shell load error:", error);
    throw error;
  }
}

type CaseNavShellLoaderProps = {
  caseId: string;
  session: CaseAccessSession;
};

export async function CaseNavShellLoader({
  caseId,
  session,
}: CaseNavShellLoaderProps) {
  const caseData = await loadCaseShellOrRedirect(session, caseId);
  const caseTitle = formatCaseCaptionTitle(caseData);

  return (
    <CaseNavWithWorkflow
      caseId={caseId}
      caseTitle={caseTitle}
      claimCount={caseData._count.claims}
      factsCount={caseData._count.facts}
      evidenceCount={caseData._count.evidence}
      analysesCount={caseData._count.analyses}
      draftsCount={caseData._count.drafts}
      caseStatus={caseData.status}
    />
  );
}

type CaseMobileHeaderTitleProps = {
  caseId: string;
  session: CaseAccessSession;
};

export async function CaseMobileHeaderTitle({
  caseId,
  session,
}: CaseMobileHeaderTitleProps) {
  const caseData = await loadCaseShellOrRedirect(session, caseId);

  return (
    <p className="min-w-0 flex-1 truncate text-center font-heading text-[13.5px] font-semibold text-navy-950">
      {formatCaseCaptionTitle(caseData)}
    </p>
  );
}