import type { ReactNode } from "react";

/** Shared layout wrapper for /login (static shell + loading placeholder). */
export function LoginShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-8 sm:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(29,95,204,0.045),transparent_72%)]"
      />
      {children}
    </div>
  );
}