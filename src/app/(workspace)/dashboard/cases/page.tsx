import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseListWhere } from "@/lib/cases/case-access";
import { CasesDirectoryLazy } from "@/components/dashboard/cases-directory-lazy";
import { MATTERS_DIRECTORY_CASES_LIMIT } from "@/lib/cases/case-list-limits";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import type { WorkspaceCaseSummary } from "@/lib/workspace/product-guide";

export const metadata: Metadata = {
  title: "Matters — Lawstack",
  description:
    "Browse, search, and resume all litigation matters in your Lawstack organization.",
};

const casesInclude = {
  _count: {
    select: {
      facts: true,
      evidence: true,
      drafts: true,
      analyses: true,
    },
  },
} satisfies Prisma.CaseInclude;

type CaseRow = Prisma.CaseGetPayload<{
  include: typeof casesInclude;
}>;

export default async function DashboardCasesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  let cases: CaseRow[] = [];
  let loadError: string | null = null;

  let totalCaseCount = 0;

  try {
    const [rows, count] = await Promise.all([
      prisma.case.findMany({
        where: caseListWhere(session),
        orderBy: { updatedAt: "desc" },
        take: MATTERS_DIRECTORY_CASES_LIMIT,
        include: casesInclude,
      }),
      getAccessibleCaseCount(session),
    ]);
    cases = rows;
    totalCaseCount = count;
  } catch (error) {
    console.error("Cases directory load error:", error);
    loadError =
      "Could not load cases. Confirm the database schema is up to date (run `npx prisma db push`).";
  }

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
    <CasesDirectoryLazy
      orgName={session.orgName}
      cases={serializedCases}
      totalCaseCount={totalCaseCount}
      casesTruncated={totalCaseCount > serializedCases.length}
      loadError={loadError}
    />
  );
}
