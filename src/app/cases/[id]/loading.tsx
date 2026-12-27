export default function CaseWorkspaceLoading() {
  return (
    <div
      className="mx-auto max-w-5xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
      aria-busy
      aria-label="Loading matter"
    >
      <div className="h-8 w-2/3 max-w-md rounded-lg bg-tint" />
      <div className="h-4 w-full max-w-2xl rounded-md bg-tint" />
      <div className="h-72 rounded-2xl bg-tint" />
    </div>
  );
}