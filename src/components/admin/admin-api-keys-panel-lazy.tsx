import dynamic from "next/dynamic";

function AdminPanelSkeleton() {
  return (
    <div
      aria-busy
      aria-label="Loading admin panel"
      className="space-y-4"
    >
      <div className="h-10 w-full max-w-md animate-pulse rounded-lg bg-tint" />
      <div className="h-48 w-full animate-pulse rounded-xl bg-tint" />
    </div>
  );
}

export const AdminApiKeysPanelLazy = dynamic(
  () =>
    import("@/components/admin/admin-api-keys-panel").then((mod) => ({
      default: mod.AdminApiKeysPanel,
    })),
  { loading: () => <AdminPanelSkeleton /> },
);