import dynamic from "next/dynamic";

function PublicIntakeSkeleton() {
  return (
    <div
      aria-busy
      aria-label="Loading intake"
      className="flex min-h-dvh items-center justify-center bg-paper px-4"
    >
      <div className="h-10 w-full max-w-md animate-pulse rounded-xl bg-tint" />
    </div>
  );
}

export const PublicIntakeFlowLazy = dynamic(
  () =>
    import("@/components/client-intake/public-intake-flow").then((mod) => ({
      default: mod.PublicIntakeFlow,
    })),
  { loading: () => <PublicIntakeSkeleton /> },
);