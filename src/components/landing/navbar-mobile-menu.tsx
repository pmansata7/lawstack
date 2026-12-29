"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Menu } from "lucide-react";

export interface NavbarLinkItem {
  href: string;
  label: string;
}

const NavbarMobileSheet = dynamic(
  () =>
    import("@/components/landing/navbar-mobile-sheet").then(
      (m) => m.NavbarMobileSheet,
    ),
  { ssr: false },
);

export function NavbarMobileMenu({ links }: { links: NavbarLinkItem[] }) {
  const [open, setOpen] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-expanded={open}
        onClick={() => {
          setHasInteracted(true);
          setOpen(true);
        }}
        className="-ml-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-navy-950 transition-colors hover:bg-tint md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      {hasInteracted ? (
        <NavbarMobileSheet
          open={open}
          onOpenChange={setOpen}
          links={links}
        />
      ) : null}
    </>
  );
}
