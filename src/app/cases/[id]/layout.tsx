import { Suspense } from "react";
import { MobileCaseStepNav } from "@/components/cases/mobile-case-step-nav";
import { WorkspaceNavigationProgress } from "@/components/dashboard/workspace-navigation-progress";
import { CaseNavLoader } from "@/components/cases/case-nav-loader";
import { CaseChatPanelLazy } from "@/components/cases/case-chat-panel-lazy";
import { CaseMobileHeaderLoader } from "@/components/cases/case-mobile-header-loader";

export default async function CaseLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="flex h-dvh flex-col overflow-x-clip bg-paper">
      <WorkspaceNavigationProgress />

      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-navy-950/[0.06] bg-surface px-3 pt-[env(safe-area-inset-top)] sm:px-4 lg:hidden">
        <Suspense
          fallback={
            <div className="flex w-full items-center justify-between gap-2">
              <div className="h-6 w-6 rounded bg-tint" />
              <div className="h-4 flex-1 rounded bg-tint" />
              <div className="h-7 w-16 rounded-full bg-tint" />
            </div>
          }
        >
          <CaseMobileHeaderLoader caseId={id} />
        </Suspense>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="hidden min-h-0 lg:flex">
          <Suspense
            fallback={
              <aside
                className="w-64 shrink-0 animate-pulse border-r border-navy-950/[0.06] bg-surface"
                aria-hidden
              />
            }
          >
            <CaseNavLoader caseId={id} />
          </Suspense>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto bg-paper">
            <Suspense
              fallback={
                <div
                  className="mx-auto max-w-5xl animate-pulse space-y-6 px-4 py-8 sm:px-6"
                  aria-busy
                  aria-label="Loading matter"
                >
                  <div className="h-8 w-56 rounded-lg bg-tint" />
                  <div className="h-64 rounded-2xl bg-tint" />
                </div>
              }
            >
              {children}
            </Suspense>
          </main>
          <CaseChatPanelLazy caseId={id} />
        </div>
      </div>

      <div className="shrink-0 border-t border-navy-950/[0.06] bg-surface px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        <MobileCaseStepNav caseId={id} />
      </div>
    </div>
  );
}