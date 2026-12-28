import dynamic from "next/dynamic";

function PanelSkeleton() {
  return (
    <div
      aria-hidden
      className="h-24 w-full animate-pulse rounded-xl bg-tint"
    />
  );
}

export const AdaptiveIntakePanelLazy = dynamic(
  () =>
    import("@/components/cases/adaptive-intake-panel").then((mod) => ({
      default: mod.AdaptiveIntakePanel,
    })),
  { loading: () => <PanelSkeleton /> },
);

export const ClientIntakeSharePanelLazy = dynamic(
  () =>
    import("@/components/client-intake/client-intake-share-panel").then(
      (mod) => ({
        default: mod.ClientIntakeSharePanel,
      }),
    ),
  { loading: () => <PanelSkeleton /> },
);

export const CaseTasksPanelLazy = dynamic(
  () =>
    import("@/components/cases/case-tasks-panel").then((mod) => ({
      default: mod.CaseTasksPanel,
    })),
  { loading: () => <PanelSkeleton /> },
);

export const CaseTeamPanelLazy = dynamic(
  () =>
    import("@/components/cases/case-team-panel").then((mod) => ({
      default: mod.CaseTeamPanel,
    })),
  { loading: () => <PanelSkeleton /> },
);