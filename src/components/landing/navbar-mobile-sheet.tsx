"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { NavbarLinkItem } from "@/components/landing/navbar-mobile-menu";

export function NavbarMobileSheet({
  open,
  onOpenChange,
  links,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  links: NavbarLinkItem[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => onOpenChange(false)}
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
            <Link href="/login" onClick={() => onOpenChange(false)}>
              Sign in
            </Link>
          </Button>
          <Button
            className="h-11 w-full rounded-full bg-navy-950 text-[14px] font-semibold text-white hover:bg-navy-900"
            asChild
          >
            <Link href="/signup" onClick={() => onOpenChange(false)}>
              Start a case
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
