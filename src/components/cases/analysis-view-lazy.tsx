import dynamic from "next/dynamic";

function AnalysisViewSkeleton() {
  return (
    <div
      aria-hidden
      className="h-72 animate-pulse rounded-2xl bg-tint"
    />
  );
}

export const AnalysisViewLazy = dynamic(
  () =>
    import("@/components/cases/analysis-view").then((mod) => ({
      default: mod.AnalysisView,
    })),
  { loading: () => <AnalysisViewSkeleton /> },
);