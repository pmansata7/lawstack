import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function Footer() {
  return (
    <footer className="bg-paper pb-[env(safe-area-inset-bottom)]">
      <div className="container-x flex flex-col gap-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-10">
        <Logo />
        <p className="text-[13px] text-ink-500">
          © {new Date().getFullYear()} Lawstack
        </p>
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px] font-medium text-ink-600 sm:gap-x-7 sm:text-[13px]">
          <Link href="/#how-it-works" className="py-1 transition-colors hover:text-navy-950">
            Process
          </Link>
          <Link href="/login" className="py-1 transition-colors hover:text-navy-950">
            Sign in
          </Link>
          <Link href="/signup" className="py-1 transition-colors hover:text-navy-950">
            Start a case
          </Link>
        </nav>
      </div>
    </footer>
  );
}
