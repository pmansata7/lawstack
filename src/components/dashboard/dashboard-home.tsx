"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import type { OnboardingPayload } from "@/components/dashboard/getting-started-panel";

const GettingStartedPanel = dynamic(
  () =>
    import("@/components/dashboard/getting-started-panel").then((mod) => ({
      default: mod.GettingStartedPanel,
    })),
  { loading: () => null },
);

export function DashboardHomeIntro({
  initialOnboarding,
}: {
  initialOnboarding?: OnboardingPayload | null;
}) {
  return (
    <Suspense fallback={null}>
      <GettingStartedPanel initialData={initialOnboarding} />
    </Suspense>
  );
}
