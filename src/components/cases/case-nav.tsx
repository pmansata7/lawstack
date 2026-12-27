"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Settings,
  FolderOpen,
  Brain,
  PenLine,
  FileCheck,
  LayoutDashboard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CaseWorkflowProgress } from "@/lib/cases/case-workflow-progress";

const STEPS = [
  { href: "setup", label: "Setup", icon: Settings },
  { href: "facts", label: "Facts & evidence", icon: FolderOpen },
  { href: "analysis", label: "Legal analysis", icon: Brain },
  { href: "draft", label: "Draft", icon: PenLine },
  { href: "review", label: "Review & file", icon: FileCheck },
] as const;

export function CaseNav({
  caseId,
  caseTitle,
  workflow,
}: {
  caseId: string;
  caseTitle: string;
  workflow: CaseWorkflowProgress;
}) {
  const pathname = usePathname();

  return (
    <aside className="flex w-[16rem] shrink-0 flex-col bg-surface p-3.5">
      <div className="rounded-2xl bg-white p-4 shadow-2xs ring-1 ring-navy-950/[0.04]">
        <p className="text-[11px] font-semibold text-brand-600">Matter</p>
        <p className="mt-1 line-clamp-2 font-heading text-[15px] font-semibold leading-snug tracking-[-0.015em] text-navy-950">
          {caseTitle}
        </p>
      </div>

      <nav className="mt-4 flex-1 space-y-1">
        {STEPS.map((step) => {
          const href = `/cases/${caseId}/${step.href}`;
          const isActive =
            pathname === href || pathname.startsWith(href + "/");
          const state = workflow[step.href];
          return (
            <Link
              key={step.href}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition-colors duration-150",
                isActive
                  ? "bg-navy-950 text-white shadow-xs"
                  : "text-ink-700 hover:bg-white/75 hover:text-navy-950",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  state === "complete" && "bg-emerald-500",
                  state === "current" &&
                    (isActive ? "bg-white" : "bg-brand-600"),
                  state === "upcoming" &&
                    (isActive ? "bg-white/50" : "bg-ink-300"),
                )}
                aria-hidden
              />
              <step.icon className="h-4 w-4 shrink-0 opacity-90" />
              <span className="leading-tight">{step.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="pt-2">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-white/75 hover:text-navy-950"
        >
          <LayoutDashboard className="h-4 w-4" />
          Back to dashboard
        </Link>
      </div>
    </aside>
  );
}
