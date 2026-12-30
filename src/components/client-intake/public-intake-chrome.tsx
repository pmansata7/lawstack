"use client";

import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ShieldCheck } from "lucide-react";

export function PublicIntakeChrome({
  firmName,
  aside,
  children,
}: {
  firmName: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh bg-navy-950 pb-[env(safe-area-inset-bottom)] text-navy-950">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(29,95,204,0.14)_0%,transparent_42%,rgba(4,30,57,1)_72%)]"
      />

      <header className="relative z-10 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
          <Logo ground="dark" showWordmark className="gap-3" />
          <div className="flex min-w-0 max-w-[62%] items-center gap-2 sm:max-w-none sm:gap-3">
            <span
              className="truncate rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white ring-1 ring-white/15 backdrop-blur-sm sm:max-w-[14rem]"
              title={firmName}
            >
              {firmName}
            </span>
            <span className="hidden items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-400" aria-hidden />
              Secure intake
            </span>
          </div>
        </div>
        <div className="h-0.5 bg-gold-400/90" aria-hidden />
      </header>

      <div className="relative z-10 lg:flex lg:min-h-[calc(100dvh-4.25rem)]">
        {aside ? (
          <div className="hidden lg:block lg:w-[min(22rem,36%)] lg:shrink-0 lg:border-r lg:border-white/10 lg:px-8 lg:py-10 xl:w-[min(26rem,38%)] xl:px-12 xl:py-12">
            {aside}
          </div>
        ) : null}

        <main className="relative flex-1 rounded-t-[1.75rem] bg-paper shadow-[0_-12px_40px_-8px_rgba(0,0,0,0.35)] lg:rounded-none lg:shadow-none">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(29,95,204,0.06),transparent_70%)] lg:h-40"
          />
          <div className="relative mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-10 lg:max-w-3xl lg:py-12">
            {children}
          </div>
        </main>
      </div>

      <p className="relative z-10 pb-4 text-center text-[11px] font-medium tracking-wide text-white/40 lg:pb-6">
        Powered by Lawstack · Encrypted client intake
      </p>
    </div>
  );
}
