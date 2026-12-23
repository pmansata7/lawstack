"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const STEPS = [
  { href: "setup", label: "Setup" },
  { href: "facts", label: "Facts" },
  { href: "analysis", label: "Analysis" },
  { href: "draft", label: "Draft" },
  { href: "review", label: "Review" },
];

export function MobileCaseStepNav({ caseId }: { caseId: string }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto">
      {STEPS.map((step) => {
        const href = `/cases/${caseId}/${step.href}`;
        const isActive =
          pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={step.href}
            href={href}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors",
              isActive
                ? "bg-navy-950 text-white"
                : "text-ink-600 hover:bg-white/70 hover:text-navy-950",
            )}
          >
            {step.label}
          </Link>
        );
      })}
    </nav>
  );
}
