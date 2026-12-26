"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "Process" },
  { href: "/#teams", label: "Teams" },
  { href: "/#design-partner", label: "Partners" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-navy-950/[0.05] bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="container-x flex h-15 items-center justify-between gap-2 sm:h-16">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation menu"
                  className="-ml-1.5 shrink-0 text-navy-950 hover:bg-tint md:hidden"
                />
              }
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent
              side="left"
              showCloseButton
              className="h-dvh w-[18rem] max-w-[85vw] border-0 bg-paper p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <SheetTitle className="sr-only">Main navigation</SheetTitle>
              <div className="pr-8">
                <Logo />
              </div>
              <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile main">
                {NAV_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-3.5 py-3 text-[15px] font-medium text-ink-700 transition-colors hover:bg-surface hover:text-navy-950"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-auto flex flex-col gap-2.5 pt-6">
                <Button
                  variant="outline"
                  className="h-11 w-full rounded-full border-navy-950/12 bg-white text-[14px] font-semibold text-navy-950"
                  asChild
                >
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button
                  className="h-11 w-full rounded-full bg-navy-950 text-[14px] font-semibold text-white hover:bg-navy-900"
                  asChild
                >
                  <Link href="/signup" onClick={() => setMobileOpen(false)}>
                    Start a case
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
          <Logo className="min-w-0" />
        </div>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-[14px] font-medium text-ink-600 transition-colors hover:text-navy-950"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
          <Button
            variant="ghost"
            className="h-9 rounded-full px-2.5 text-[12.5px] font-medium text-ink-700 hover:bg-tint/80 hover:text-navy-950 sm:px-4 sm:text-[13px]"
            asChild
          >
            <Link href="/login">Sign in</Link>
          </Button>
          <Button
            className="h-9 rounded-full bg-navy-950 px-3 text-[12px] font-semibold text-white shadow-xs hover:bg-navy-900 sm:px-4.5 sm:text-[13px]"
            asChild
          >
            <Link href="/signup">Start a case</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
