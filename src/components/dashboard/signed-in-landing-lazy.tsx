import dynamic from "next/dynamic";

function LandingSkeleton() {
  return (
    <div
      aria-hidden
      className="min-h-[480px] w-full animate-pulse rounded-xl bg-tint"
    />
  );
}

export const SignedInLandingLazy = dynamic(
  () =>
    import("@/components/dashboard/signed-in-landing").then((mod) => ({
      default: mod.SignedInLanding,
    })),
  { loading: () => <LandingSkeleton /> },
);