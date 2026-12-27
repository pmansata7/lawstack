import dynamic from "next/dynamic";

function EvalsDashboardSkeleton() {
  return (
    <div
      aria-hidden
      className="mx-auto max-w-7xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
    >
      <div className="h-10 w-48 rounded-lg bg-tint" />
      <div className="h-64 rounded-2xl bg-tint" />
    </div>
  );
}

export const AdminEvalsDashboardLazy = dynamic(
  () =>
    import("@/components/admin/evals-dashboard").then((mod) => ({
      default: mod.AdminEvalsDashboard,
    })),
  { loading: () => <EvalsDashboardSkeleton /> },
);