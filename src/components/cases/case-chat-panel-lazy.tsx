import dynamic from "next/dynamic";

function CaseChatRailSkeleton() {
  return (
    <div
      aria-hidden
      className="hidden h-full w-[22rem] shrink-0 border-l border-navy-950/[0.06] bg-surface lg:block"
    />
  );
}

export const CaseChatPanelLazy = dynamic(
  () =>
    import("@/components/cases/case-chat-panel").then((mod) => ({
      default: mod.CaseChatPanel,
    })),
  {
    loading: () => <CaseChatRailSkeleton />,
  },
);