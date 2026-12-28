import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { canInviteOrgMembers } from "@/lib/auth/roles";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import { SignedInLandingLazy } from "@/components/dashboard/signed-in-landing-lazy";
import { rollupMetricsFromDashboardCases } from "@/lib/workspace/rollup-case-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";
import {
  getWorkspaceHomeCaseRows,
  type WorkspaceHomeCaseRow,
} from "@/lib/workspace/workspace-home-cases";

export const metadata: Metadata = {
  title: "Workspace — Lawstack",
  description:
    "Your Lawstack litigation workspace: organize facts, map claim elements, analyze dismissal risk, and draft court-ready pleadings.",
};

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  let cases: WorkspaceHomeCaseRow[] = [];
  let loadError: string | null = null;

  const [totalCaseCount, casesResult] = await Promise.all([
    getAccessibleCaseCount(session),
    getWorkspaceHomeCaseRows(session)
      .then((rows) => ({ rows, error: null as string | null }))
      .catch((error) => {
        console.error("Dashboard cases load error:", error);
        return {
          rows: [] as WorkspaceHomeCaseRow[],
          error:
            "Could not load cases. Confirm the database schema is up to date (run `npx prisma db push`).",
        };
      }),
  ]);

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
      orgId={session.orgId}
      orgName={session.orgName}
      orgType={session.orgType}
      role={session.role}
      isSuperAdmin={session.isSuperAdmin}
      cases={serializedCases}
      initialWorkspaceMetrics={rollupMetricsFromDashboardCases(
        serializedCases,
        totalCaseCount,
      )}
      totalCaseCount={totalCaseCount}
      casesTruncated={totalCaseCount > serializedCases.length}
      loadError={loadError}
      canInviteTeammates={canInviteOrgMembers(session)}
    />
  );
}