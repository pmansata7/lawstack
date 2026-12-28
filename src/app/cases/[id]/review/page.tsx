import { getSession } from "@/lib/auth/session";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import { notFound } from "next/navigation";
import { ReviewViewLazy } from "@/components/cases/review-view-lazy";
import {
  caseAnalysisInclude,
  caseDraftInclude,
} from "@/lib/cases/case-workflow-includes";

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const { id } = await params;

  const caseData = await getCaseForSession(session, id, {
    ...caseDraftInclude,
    ...caseAnalysisInclude,
  });

  if (!caseData) notFound();

  return (
    <div className="mx-auto max-w-6xl p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
      <div className="mb-5 sm:mb-6">
        <h1 className="heading-display text-[24px] sm:text-[28px]">
          Review & File
        </h1>
        <p className="mt-1 text-[14px] text-ink-600 sm:text-[14.5px]">
          Refine, collaborate, and export for filing in state or federal court.
        </p>
      </div>

      <ReviewViewLazy
        caseId={id}
        draft={caseData.drafts[0]}
        analysis={caseData.analyses[0]}
      />
    </div>
  );
}
