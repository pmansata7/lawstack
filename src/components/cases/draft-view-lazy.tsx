import dynamic from "next/dynamic";

function DraftViewSkeleton() {
  return (
    <div
      aria-hidden
      className="h-72 animate-pulse rounded-2xl bg-tint"
    />
  );
}

export const DraftViewLazy = dynamic(
  () =>
    import("@/components/cases/draft-view").then((mod) => ({
      default: mod.DraftView,
    })),
  { loading: () => <DraftViewSkeleton /> },
);