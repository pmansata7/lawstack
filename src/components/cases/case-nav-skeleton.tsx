import { cn } from "@/lib/utils";

export function CaseNavSkeleton({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        "flex w-[16rem] shrink-0 animate-pulse flex-col bg-surface p-3.5",
        className,
      )}
      aria-busy
      aria-label="Loading matter navigation"
    >
      <div className="rounded-2xl bg-white p-4 shadow-2xs ring-1 ring-navy-950/[0.04]">
        <div className="h-3 w-12 rounded bg-tint" />
        <div className="mt-3 h-5 w-full rounded bg-tint" />
        <div className="mt-2 h-5 w-4/5 rounded bg-tint" />
      </div>
      <div className="mt-4 flex-1 space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 rounded-xl bg-tint" />
        ))}
      </div>
    </aside>
  );
}