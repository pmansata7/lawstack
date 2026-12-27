export default function SettingsLoading() {
  return (
    <div
      className="mx-auto max-w-3xl animate-pulse space-y-6 px-4 py-8 sm:px-8"
      aria-busy
      aria-label="Loading settings"
    >
      <div className="h-4 w-32 rounded-md bg-tint" />
      <div className="h-10 w-full max-w-md rounded-lg bg-tint" />
      <div className="h-64 rounded-2xl bg-tint" />
    </div>
  );
}