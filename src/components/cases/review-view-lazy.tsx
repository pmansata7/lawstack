import dynamic from "next/dynamic";

function ReviewViewSkeleton() {
  return (
    <div
      aria-hidden
      className="h-80 animate-pulse rounded-2xl bg-tint"
    />
  );
}

export const ReviewViewLazy = dynamic(
  () =>
    import("@/components/cases/review-view").then((mod) => ({
      default: mod.ReviewView,
    })),
  { loading: () => <ReviewViewSkeleton /> },
);