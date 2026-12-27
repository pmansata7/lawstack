import { cn } from "@/lib/utils";

export function DashboardSidebarSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <aside
      aria-hidden
      className={cn(
        "flex h-full w-[17.5rem] shrink-0 animate-pulse flex-col border-r border-white/10 bg-navy-950",
        className,
      )}
    >
      <div className="h-15 shrink-0 px-5 pt-4">
        <div className="h-6 w-28 rounded-md bg-white/10" />
      </div>
      <div className="px-4 pb-2">
        <div className="h-9.5 w-full rounded-lg bg-white/10" />
      </div>
      <div className="min-h-0 flex-1 space-y-4 px-4 py-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-8 rounded-lg bg-white/8" />
        ))}
      </div>
      <div className="shrink-0 border-t border-white/10 px-4 py-3">
        <div className="h-14 rounded-xl bg-white/8" />
      </div>
    </aside>
  );
}