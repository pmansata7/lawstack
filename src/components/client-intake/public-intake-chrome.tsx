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
    <div className="relative flex min-h-dvh flex-col bg-navy-950 text-navy-950">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(29,95,204,0.14)_0%,transparent_42%,rgba(4,30,57,1)_72%)]"
      />

      <header className="relative z-10 shrink-0 pt-[env(safe-area-inset-top)]">
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-8 sm:py-4 ${
            aside ? "xl:px-12" : "mx-auto max-w-6xl"
          }`}
        >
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

      <div className="relative z-10 flex flex-1 flex-col lg:flex-row">
        {aside ? (
          <div className="hidden lg:block lg:w-[min(22rem,36%)] lg:shrink-0 lg:border-r lg:border-white/10 lg:px-8 lg:py-10 xl:w-[min(26rem,38%)] xl:px-12 xl:py-12">
            {aside}
          </div>
        ) : null}

        <main className="relative flex flex-1 flex-col bg-paper pb-[env(safe-area-inset-bottom)]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(29,95,204,0.05),transparent_70%)] lg:h-40"
          />
          <div
            className={`relative mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6 sm:px-8 sm:py-10 lg:max-w-3xl lg:py-12 ${
              aside ? "" : "justify-center"
            }`}
          >
            {children}
          </div>
          <footer className="relative mt-auto px-4 pb-5 pt-2 text-center sm:pb-6">
            <p className="text-[11px] font-medium tracking-wide text-ink-400">
              Powered by Lawstack · Private client intake
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
