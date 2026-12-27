import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getCaseShellForSession } from "@/lib/cases/get-case-for-org";
import { CaseNavWithWorkflow } from "@/components/cases/case-nav-workflow";
export async function CaseNavLoader({ caseId }: { caseId: string }) {
  const session = await getSession();
  if (!session) redirect("/login");

  let caseData;
  try {
    caseData = await getCaseShellForSession(session, caseId);
  } catch (error) {
    console.error("Case nav load error:", error);
    throw error;
  }

  if (!caseData) redirect("/dashboard");

  return (
    <CaseNavWithWorkflow
      caseId={caseId}
      caseTitle={caseData.title}
      claimCount={caseData._count.claims}
      factsCount={caseData._count.facts}
      evidenceCount={caseData._count.evidence}
      analysesCount={caseData._count.analyses}
      draftsCount={caseData._count.drafts}
      caseStatus={caseData.status}
    />
  );
}