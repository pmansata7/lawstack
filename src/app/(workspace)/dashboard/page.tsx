import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { getSession } from "@/lib/auth/session";
import { canInviteOrgMembers } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { caseListWhere } from "@/lib/cases/case-access";
import { getWorkspaceSidebarContext } from "@/lib/workspace/get-workspace-context";
import { getWorkspaceOnboarding } from "@/lib/onboarding/workspace-onboarding";
import { SignedInLandingLazy } from "@/components/dashboard/signed-in-landing-lazy";
import { DASHBOARD_HOME_CASES_LIMIT } from "@/lib/cases/case-list-limits";
import { loadWorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";

export const metadata: Metadata = {
  title: "Workspace — Lawstack",
  description:
    "Your Lawstack litigation workspace: organize facts, map claim elements, analyze dismissal risk, and draft court-ready pleadings.",
};

const dashboardCaseInclude = {
  _count: {
    select: {
      facts: true,
      evidence: true,
      drafts: true,
      analyses: true,
    },
  },
} satisfies Prisma.CaseInclude;

type DashboardCase = Prisma.CaseGetPayload<{
  include: typeof dashboardCaseInclude;
}>;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  let cases: DashboardCase[] = [];
  let loadError: string | null = null;

  const [sidebarContext, casesResult, orgMetrics, orgMemberCount, onboarding] =
    await Promise.all([
    getWorkspaceSidebarContext(session),
    prisma.case
      .findMany({
        where: caseListWhere(session),
        orderBy: { updatedAt: "desc" },
        take: DASHBOARD_HOME_CASES_LIMIT,
        include: dashboardCaseInclude,
      })
      .then((rows) => ({ rows, error: null as string | null }))
      .catch((error) => {
        console.error("Dashboard cases load error:", error);
        return {
          rows: [] as DashboardCase[],
          error:
            "Could not load cases. Confirm the database schema is up to date (run `npx prisma db push`).",
        };
      }),
    loadWorkspaceOrgMetrics(session).catch(() => ({
      caseCount: 0,
      factCount: 0,
      evidenceCount: 0,
      analysisCount: 0,
      draftCount: 0,
    })),
    prisma.orgMember.count({ where: { organizationId: session.orgId } }),
    getWorkspaceOnboarding(session, {
      orgType: session.orgType,
      role: session.role,
      isSuperAdmin: session.isSuperAdmin,
    }),
  ]);

  const totalCaseCount = orgMetrics.caseCount;

  cases = casesResult.rows;
  loadError = casesResult.error;

  const serializedCases: WorkspaceCaseSummary[] = cases.map((item) => ({
    id: item.id,
    title: item.title,
    status: item.status,
    courtType: item.courtType,
    jurisdiction: item.jurisdiction,
    updatedAt: item.updatedAt.toISOString(),
    counts: {
      facts: item._count.facts,
      evidence: item._count.evidence,
      analyses: item._count.analyses,
      drafts: item._count.drafts,
    },
  }));

  return (
    <SignedInLandingLazy
      orgName={session.orgName}
      orgType={session.orgType}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      aiReady={sidebarContext.aiReady}
      aiProviderLabel={
        session.isSuperAdmin
          ? sidebarContext.aiProviderLabel
          : sidebarContext.aiReady
            ? "Ready"
            : "Unavailable"
      }
      cases={serializedCases}
      workspaceMetrics={orgMetrics}
      totalCaseCount={totalCaseCount}
      casesTruncated={totalCaseCount > serializedCases.length}
      loadError={loadError}
      orgMemberCount={orgMemberCount}
      canInviteTeammates={canInviteOrgMembers(session)}
      initialOnboarding={{
        showPanel: onboarding.showPanel,
        steps: onboarding.steps,
      }}
    />
  );
}
