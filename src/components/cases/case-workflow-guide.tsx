import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CaseWorkflowGuide({
  isExample,
}: {
  caseId: string;
  isExample: boolean;
}) {
  if (!isExample) {
    return null;
  }

  return (
    <div className="mb-6 rounded-2xl border border-amber-500/25 bg-amber-50/70 px-4 py-3.5 sm:px-5 sm:py-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
        Sample matter
      </p>
      <p className="mt-1 text-sm leading-relaxed text-ink-700">
        This is a pre-populated sample matter created for testing. You can
        delete it anytime using the Delete button below without affecting your
        real matters.
      </p>
      <div className="mt-3">
        <Button size="sm" variant="outline" className="rounded-full px-4" asChild>
          <Link href="/dashboard/cases/new">Start a real matter</Link>
        </Button>
      </div>
    </div>
  );
}
