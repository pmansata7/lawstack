export default function WorkspaceLoading() {
  return (
    <div
      className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
      aria-busy
      aria-label="Loading workspace"
    >
      <div className="h-32 rounded-2xl bg-tint" />
      <div className="h-48 rounded-2xl bg-tint" />
      <div className="h-24 rounded-2xl bg-tint" />
    </div>
  );
}