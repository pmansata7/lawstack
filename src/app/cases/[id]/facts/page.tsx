import { getSession } from "@/lib/auth/session";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import {
  loadCaseTasksForSession,
  loadCaseTeamForSession,
} from "@/lib/cases/case-panels-data";
import type { Prisma } from "@prisma/client";
import { notFound } from "next/navigation";
import { FactsTabs } from "@/components/cases/facts-tabs";
import { AdaptiveIntakePanel } from "@/components/cases/adaptive-intake-panel";
import { ClientIntakeSharePanel } from "@/components/client-intake/client-intake-share-panel";
import { SmallClaimsGuide } from "@/components/cases/small-claims-guide";
import { WorkflowTooltip } from "@/components/cases/workflow-tooltips";
import { CaseTasksPanel } from "@/components/cases/case-tasks-panel";
import { CaseTeamPanel } from "@/components/cases/case-team-panel";

export default async function FactsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const factsInclude = {
    claims: true,
    facts: { orderBy: { createdAt: "desc" } },
    evidence: { orderBy: { createdAt: "desc" } },
    transcripts: { orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }] },
    timeline: { orderBy: { date: "asc" } },
    witnesses: { orderBy: { createdAt: "desc" } },
    damages: { orderBy: { createdAt: "desc" } },
  } satisfies Prisma.CaseInclude;

  const [caseData, initialTasks, initialTeam] = await Promise.all([
    getCaseForSession(session, id, factsInclude),
    loadCaseTasksForSession(session, id),
    loadCaseTeamForSession(session, id),
  ]);

  if (!caseData) notFound();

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
      <ClientIntakeSharePanel caseId={id} />
      <AdaptiveIntakePanel caseId={id} />
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <FactsTabs caseId={id} initialData={caseData} />
        </div>
        <div className="min-w-0 space-y-4">
          <CaseTeamPanel
            key={(initialTeam?.collaborators ?? [])
              .map((row) => row.id)
              .join(",")}
            caseId={id}
            initialTeam={
              initialTeam ?? { collaborators: [], members: [] }
            }
          />
          <CaseTasksPanel
            key={initialTasks.map((row) => row.id).join(",")}
            caseId={id}
            currentUserEmail={session.email}
            initialTasks={initialTasks}
          />
        </div>
      </div>
    </div>
  );
}
