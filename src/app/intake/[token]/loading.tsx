export default function PublicIntakeLoading() {
  return (
    <div
      aria-busy
      aria-label="Loading intake"
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-navy-950 px-4"
    >
      <div className="h-1 w-24 bg-gold-400/80" aria-hidden />
      <div className="h-9 w-9 animate-pulse rounded-full bg-brand-600/30" />
      <p className="text-sm font-medium text-white/60">Loading secure intake…</p>
    </div>
  );
}