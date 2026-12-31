import { getSession } from "@/lib/auth/session";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight, Gavel } from "lucide-react";
import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog";
import type { ReactNode } from "react";
import {
  getClaimLabel,
  getCourtTypeLabel,
  type CaseCourtType,
} from "@/lib/legal/claim-templates";
import { CaseWorkflowGuide } from "@/components/cases/case-workflow-guide";
import { isExampleMatterTitle } from "@/lib/workspace/product-guide";
import { formatCaseCaptionTitle } from "@/lib/legal/case-caption";

export default async function CaseSetupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { id } = await params;

  const caseData = await getCaseForSession(session, id, {
    claims: true,
  });

  if (!caseData) notFound();

  const caseTitle = formatCaseCaptionTitle(caseData);
  const isExample = isExampleMatterTitle(caseTitle);

  return (
    <div className="mx-auto max-w-4xl p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
      <CaseWorkflowGuide caseId={id} isExample={isExample} />
      <h1 className="heading-display mb-5 text-[24px] sm:mb-6 sm:text-[28px]">
        Case setup
      </h1>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Case Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <DetailRow label="Title" value={caseTitle} />
            <DetailRow
              label="Court Type"
              value={getCourtTypeLabel(caseData.courtType as CaseCourtType)}
            />
            <DetailRow label="Jurisdiction" value={caseData.jurisdiction} />
            <DetailRow label="Court Name" value={caseData.courtName ?? "—"} />
            <DetailRow label="Case Number" value={caseData.caseNumber ?? "—"} />
            <DetailRow label="Plaintiff" value={caseData.plaintiff ?? "—"} />
            <DetailRow label="Defendant" value={caseData.defendant ?? "—"} />
            <DetailRow
              label="Opposing Party"
              value={caseData.opposingParty ?? "—"}
            />
            <div className="pt-2">
              <DetailRow
                label="Status"
                value={<Badge variant="secondary">{caseData.status}</Badge>}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Claims ({caseData.claims.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {caseData.claims.map((claim) => {
              const elements = claim.elements as Array<{
                element: string;
                description: string;
                satisfied: boolean;
              }>;
              return (
                <div key={claim.id} className="rounded-xl bg-surface/75 p-3.5">
                  <div className="flex items-center gap-2">
                    <Gavel className="h-4 w-4 shrink-0 text-brand-600" />
                    <span className="min-w-0 break-words font-semibold text-navy-950">
                      {getClaimLabel(claim.claimType)}
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    {elements?.map((e) => (
                      <div
                        key={e.element}
                        className="flex items-start gap-2 text-xs text-ink-600"
                      >
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${e.satisfied ? "bg-success-500" : "bg-ink-300"}`}
                        />
                        <span className="min-w-0 break-words">{e.element}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <DeleteCaseDialog caseId={id} caseTitle={caseTitle} />
        <Button className="h-11 w-full rounded-full px-5 sm:h-9 sm:w-auto" asChild>
          <Link href={`/cases/${id}/facts`}>
            Continue to Facts & Evidence
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">{label}</span>
      <span className="min-w-0 break-words font-medium sm:text-right">{value}</span>
    </div>
  );
}
