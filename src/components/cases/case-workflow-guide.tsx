import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CaseWorkflowGuide({
  caseId,
  isExample,
}: {
  caseId: string;
  isExample: boolean;
}) {
  return (
    <div className="mb-6 rounded-2xl bg-surface px-4 py-4 sm:px-6 sm:py-5">
      <p className="section-kicker">Workflow</p>
      <p className="mt-1 font-heading text-base font-semibold tracking-[-0.02em] text-navy-950 sm:text-lg">
        {isExample
          ? "You’re in the example matter"
          : "Five stops to a filing-ready complaint"}
      </p>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">
        {isExample
          ? "Facts and damages are pre-filled so you can run analysis and generate a draft immediately. When you’re ready, create a new case and paste your client’s narrative—AI intake will map parties, claims, and elements."
          : "Build the record on Facts, run Legal analysis to close element gaps, then Draft and export from Review. Use the matter chat to ask questions about this file."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button size="sm" className="rounded-full px-4" asChild>
          <Link href={`/cases/${caseId}/facts`}>
            {isExample ? "Explore facts" : "Continue to facts"}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
        {isExample && (
          <Button
            size="sm"
            variant="outline"
            className="rounded-full px-4"
            asChild
          >
            <Link href="/dashboard/cases/new">Start a real matter</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
