import { getSession } from "@/lib/auth/session";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import {
  loadCaseTasksForSession,
  loadCaseTeamForSession,
} from "@/lib/cases/case-panels-data";
import { factsPagePrimaryInclude } from "@/lib/cases/facts-page-primary-include";
import { notFound } from "next/navigation";
import { FactsTabsLazy } from "@/components/cases/facts-tabs-lazy";
import {
  AdaptiveIntakePanelLazy,
  CaseTasksPanelLazy,
  CaseTeamPanelLazy,
  ClientIntakeSharePanelLazy,
} from "@/components/cases/facts-page-panels-lazy";
import { SmallClaimsGuide } from "@/components/cases/small-claims-guide";
import { WorkflowTooltip } from "@/components/cases/workflow-tooltips";
export default async function FactsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const [caseData, initialTasks, initialTeam] = await Promise.all([
    getCaseForSession(session, id, factsPagePrimaryInclude),
    loadCaseTasksForSession(session, id),
    loadCaseTeamForSession(session, id),
  ]);

  if (!caseData) notFound();

  const tabCounts = {
    timeline: caseData._count.timeline,
    witnesses: caseData._count.witnesses,
    damages: caseData._count.damages,
  };
  const primaryTotals = {
    facts: caseData._count.facts,
    evidence: caseData._count.evidence,
  };
  const primaryTruncated = {
    facts: primaryTotals.facts > caseData.facts.length,
    evidence: primaryTotals.evidence > caseData.evidence.length,
  };

  return (
    <div className="mx-auto max-w-5xl p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
      <div className="mb-5 flex items-start justify-between gap-4 sm:mb-6">
        <div className="min-w-0">
          <h1 className="heading-display flex flex-wrap items-center gap-2 text-[24px] sm:text-[28px]">
            Facts & Evidence
            <WorkflowTooltip step="facts" />
          </h1>
          <p className="mt-1 text-[14px] text-ink-600 sm:text-[14.5px]">
            Capture and structure key facts with supporting evidence.
          </p>
        </div>
      </div>

      <SmallClaimsGuide
        caseId={id}
        jurisdiction={caseData.jurisdiction}
        guided={caseData.guidedSmallClaims}
      />
      <ClientIntakeSharePanelLazy caseId={id} />
      <AdaptiveIntakePanelLazy caseId={id} />
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <FactsTabsLazy
            caseId={id}
            initialData={{
              id: caseData.id,
              claims: caseData.claims,
              facts: caseData.facts,
              evidence: caseData.evidence,
              transcripts: caseData.transcripts,
              timeline: [],
              witnesses: [],
              damages: [],
            }}
            tabCounts={tabCounts}
            primaryTotals={primaryTotals}
            primaryTruncated={primaryTruncated}
          />
        </div>
        <div className="min-w-0 space-y-4">
          <CaseTeamPanelLazy
            caseId={id}
            initialTeam={
              initialTeam ?? { collaborators: [], members: [] }
            }
          />
          <CaseTasksPanelLazy
            caseId={id}
            currentUserEmail={session.email}
            initialTasks={initialTasks}
          />
        </div>
      </div>
    </div>
  );
}
