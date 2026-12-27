export default function DashboardLoading() {
  return (
    <div
      className="mx-auto max-w-6xl animate-pulse space-y-8 px-4 py-8 sm:px-8"
      aria-busy
      aria-label="Loading workspace"
    >
      <div className="space-y-3">
        <div className="h-4 w-40 rounded-md bg-tint" />
        <div className="h-9 w-full max-w-lg rounded-lg bg-tint" />
      </div>
      <div className="h-[5.5rem] rounded-2xl bg-tint" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-44 rounded-2xl bg-tint" />
        <div className="hidden h-44 rounded-2xl bg-tint md:block" />
      </div>
    </div>
  );
}