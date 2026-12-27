export default function PublicIntakeLoading() {
  return (
    <div
      aria-busy
      aria-label="Loading intake"
      className="flex min-h-dvh items-center justify-center bg-paper px-4"
    >
      <div className="h-10 w-full max-w-md animate-pulse rounded-xl bg-tint" />
    </div>
  );
}