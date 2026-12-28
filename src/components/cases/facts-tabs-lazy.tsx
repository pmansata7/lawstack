import dynamic from "next/dynamic";

function FactsTabsSkeleton() {
  return (
    <div
      aria-hidden
      className="h-64 w-full animate-pulse rounded-xl bg-tint"
    />
  );
}

export const FactsTabsLazy = dynamic(
  () =>
    import("@/components/cases/facts-tabs").then((mod) => ({
      default: mod.FactsTabs,
    })),
  { loading: () => <FactsTabsSkeleton /> },
);