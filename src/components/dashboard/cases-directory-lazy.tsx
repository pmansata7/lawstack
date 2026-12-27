import dynamic from "next/dynamic";

function CasesDirectorySkeleton() {
  return (
    <div
      aria-hidden
      className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
    >
      <div className="h-10 w-64 rounded-lg bg-tint" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-44 rounded-2xl bg-tint" />
        <div className="h-44 rounded-2xl bg-tint max-md:hidden" />
      </div>
    </div>
  );
}

export const CasesDirectoryLazy = dynamic(
  () =>
    import("@/components/dashboard/cases-directory").then((mod) => ({
      default: mod.CasesDirectory,
    })),
  { loading: () => <CasesDirectorySkeleton /> },
);