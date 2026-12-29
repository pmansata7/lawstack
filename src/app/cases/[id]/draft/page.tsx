import { getSession } from "@/lib/auth/session";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import { notFound } from "next/navigation";
import { DraftViewLazy } from "@/components/cases/draft-view-lazy";
import { caseDraftInclude } from "@/lib/cases/case-workflow-includes";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

export default async function DraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const caseData = await getCaseForSession(session, id, caseDraftInclude);

  if (!caseData) notFound();

  return (
    <div className="mx-auto max-w-5xl p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="heading-display text-[24px] sm:text-[28px]">
            Draft Your Pleading
          </h1>
          <p className="mt-1 text-[14px] text-ink-600 sm:text-[14.5px]">
            Generate a structured complaint with citations and legal precision.
          </p>
        </div>
        {caseData.drafts.length > 0 && (
          <Button className="h-10 w-full rounded-full px-5 sm:h-9 sm:w-auto" asChild>
            <Link href={`/cases/${id}/review`}>
              Continue to Review & File
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>

      <DraftViewLazy caseId={id} caseData={{ drafts: caseData.drafts }} />
    </div>
  );
}
