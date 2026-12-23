"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "Process" },
  { href: "/#teams", label: "Teams" },
  { href: "/#design-partner", label: "Partners" },
];

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 bg-paper/85 backdrop-blur-md">
      <div className="container-x flex h-16 items-center justify-between">
        <Logo />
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
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            className="h-9 rounded-full px-4 text-[13px] font-medium text-ink-700 hover:bg-tint/80 hover:text-navy-950"
            asChild
          >
            <Link href="/login">Sign in</Link>
          </Button>
          <Button
            className="h-9 rounded-full bg-navy-950 px-4.5 text-[13px] font-semibold text-white shadow-xs hover:bg-navy-900"
            asChild
          >
            <Link href="/signup">Start a case</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
