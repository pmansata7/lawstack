"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

export function DraftReviewPanel({
  caseId,
  draftId,
  initialReport,
}: {
  caseId: string;
  draftId: string;
  initialReport?: {
    overallScore?: number;
    filingReady?: boolean;
    summary?: string;
    issues?: Array<{ severity: string; section: string; issue: string }>;
  } | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(initialReport);

  const runReview = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/cases/${caseId}/drafts/${draftId}/review`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Review failed");
      setReport(data.report);
      toast.success("Review agent finished");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Review failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-w-0 rounded-2xl bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-navy-950 shadow-2xs">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <h3 className="font-heading font-semibold tracking-[-0.015em] text-navy-950">
            Draft review agent
          </h3>
        </div>
        <Button size="sm" className="shrink-0 rounded-full px-4" onClick={runReview} disabled={loading}>
          {loading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
          Run review
        </Button>
      </div>
      {report && (
        <div className="mt-3 space-y-2 break-words text-sm">
          <div className="flex flex-wrap gap-2">
            {report.overallScore != null && (
              <Badge>Score {report.overallScore}/100</Badge>
            )}
            <Badge variant={report.filingReady ? "default" : "secondary"}>
              {report.filingReady ? "Filing ready" : "Needs work"}
            </Badge>
          </div>
          {report.summary && <p className="text-ink-600">{report.summary}</p>}
          {report.issues?.slice(0, 5).map((issue, i) => (
            <p key={i} className="text-xs text-ink-600">
              <span className="font-medium uppercase">{issue.severity}</span>{" "}
              {issue.section}: {issue.issue}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
