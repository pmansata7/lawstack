import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { AnalysisView } from "@/components/cases/analysis-view";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { WorkflowTooltip } from "@/components/cases/workflow-tooltips";

export default async function AnalysisPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const caseData = await prisma.case.findFirst({
    where: { id, organizationId: session.orgId },
    include: {
      claims: true,
      facts: true,
      evidence: true,
      timeline: { orderBy: { date: "asc" } },
      witnesses: true,
      damages: true,
      analyses: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!caseData) notFound();

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="heading-display flex items-center gap-2 text-[26px] sm:text-[28px]">
            AI Legal Analysis
            <WorkflowTooltip step="analysis" />
          </h1>
          <p className="mt-1 text-[14.5px] text-ink-600">
            Map facts to legal elements and identify potential vulnerabilities.
          </p>
        </div>
        {caseData.analyses.length > 0 && (
          <Button className="rounded-full px-5" asChild>
            <Link href={`/cases/${id}/draft`}>
              Continue to Draft
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>

      <AnalysisView caseId={id} caseData={caseData} />
    </div>
  );
}
