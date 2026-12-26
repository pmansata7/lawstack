"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brain, FileCheck, FolderOpen, PenLine, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { href: "setup", label: "Setup", icon: Settings },
  { href: "facts", label: "Facts", icon: FolderOpen },
  { href: "analysis", label: "Analysis", icon: Brain },
  { href: "draft", label: "Draft", icon: PenLine },
  { href: "review", label: "Review", icon: FileCheck },
] as const;

export function MobileCaseStepNav({ caseId }: { caseId: string }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Case workflow steps"
      className="grid grid-cols-5 gap-1"
    >
      {STEPS.map((step) => {
        const href = `/cases/${caseId}/${step.href}`;
        const isActive =
          pathname === href || pathname.startsWith(href + "/");
        const Icon = step.icon;
        return (
          <Link
            key={step.href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors",
              isActive
                ? "bg-navy-950 text-white shadow-2xs"
                : "text-ink-600 hover:bg-white/70 hover:text-navy-950",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate leading-none">{step.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
