import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { NavbarMobileMenu } from "@/components/landing/navbar-mobile-menu";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "Process" },
  { href: "/#teams", label: "Teams" },
  { href: "/#design-partner", label: "Partners" },
];

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-navy-950/[0.06] bg-paper pt-[env(safe-area-inset-top)]">
      <div className="container-x flex h-15 items-center justify-between gap-2 sm:h-16">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <NavbarMobileMenu links={NAV_LINKS} />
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
