"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Cpu,
  FileText,
  FolderOpen,
  Home,
  LogOut,
  Plug,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { ExampleCaseButton } from "@/components/dashboard/example-case-button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  WORKFLOW_STAGES,
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
  getOrgOrientationCopy,
  getStageHref,
  type WorkflowStageId,
} from "@/lib/workspace/product-guide";

export interface DashboardSidebarProps {
  orgName: string;
  orgType: string;
  email: string;
  role?: string;
  caseCount?: number;
  latestCase?: {
    id: string;
    title: string;
    status: string;
  } | null;
  aiReady?: boolean;
  inDrawer?: boolean;
  onNavigate?: () => void;
  className?: string;
}

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Home", icon: Home, exact: true },
  { href: "/dashboard/cases", label: "Matters", icon: FolderOpen, exact: false },
] as const;

const SETTINGS_NAV = [
  { href: "/settings/ai", label: "AI Provider", icon: Cpu, exact: false },
  {
    href: "/settings/templates",
    label: "Firm Templates",
    icon: FileText,
    exact: false,
  },
  {
    href: "/settings/integrations",
    label: "Integrations",
    icon: Plug,
    exact: false,
  },
  {
    href: "/settings/analytics",
    label: "Analytics",
    icon: BarChart3,
    exact: false,
  },
  { href: "/settings", label: "Organization", icon: Building2, exact: true },
] as const;

export function DashboardSidebar({
  orgName,
  orgType,
  email,
  role = "ATTORNEY",
  caseCount = 0,
  latestCase = null,
  aiReady = false,
  inDrawer = false,
  onNavigate,
  className,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [guideOpen, setGuideOpen] = useState(true);
  const [selectedStage, setSelectedStage] = useState<WorkflowStageId>("setup");

  const orientation = getOrgOrientationCopy(orgType);

  const handleLogout = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    onNavigate?.();
    router.push("/login");
    router.refresh();
  };

  const isPathActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside
      aria-label="Workspace navigation and product guide"
      className={cn(
        "flex h-full w-[18.75rem] shrink-0 flex-col border-r border-navy-950/12 bg-surface",
        className,
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center justify-between border-b border-navy-950/10 px-5",
          inDrawer && "pr-12",
        )}
      >
        <Logo href="/dashboard" />
        {!inDrawer && (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-500">
            {formatOrgTypeLabel(orgType)}
          </span>
        )}
      </div>

      {/* Primary create action */}
      <div className="shrink-0 px-4 pt-4 pb-2">
        <Button
          asChild
          className="h-9 w-full justify-center rounded-md bg-navy-950 text-[13px] font-semibold text-white hover:bg-navy-900"
        >
          <Link href="/dashboard/cases/new" onClick={onNavigate}>
            <Plus className="h-4 w-4" />
            New matter
          </Link>
        </Button>
      </div>

      {/* Scrollable center: Nav + Product Explainer + Settings */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-3">
        {/* Primary navigation */}
        <nav aria-label="Workspace" className="space-y-0.5">
          <p className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
            Workspace
          </p>
          {PRIMARY_NAV.map((item) => {
            const active = isPathActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-navy-950 text-white"
                    : "text-ink-700 hover:bg-tint hover:text-navy-950",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.href === "/dashboard/cases" && (
                  <span
                    className={cn(
                      "font-mono text-[11px] tabular-nums",
                      active ? "text-white/75" : "text-ink-500",
                    )}
                  >
                    {caseCount}
                  </span>
                )}
              </Link>
            );
          })}

          {latestCase && (
            <Link
              href={getCaseResumeHref(latestCase.id, latestCase.status)}
              onClick={onNavigate}
              className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-navy-950/10 bg-paper px-2.5 py-2 text-left transition-colors hover:bg-tint"
            >
              <div className="min-w-0">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-500">
                  Resume latest
                </p>
                <p className="truncate text-[12px] font-medium text-navy-950">
                  {latestCase.title}
                </p>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-500" />
            </Link>
          )}
        </nav>

        {/* Product Explainer Rail Module */}
        <section
          aria-label="How Lawstack works"
          className="border border-navy-950/12 bg-paper"
        >
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="flex w-full items-center justify-between gap-2 border-b border-navy-950/10 px-3 py-2.5 text-left transition-colors hover:bg-tint/70"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-3.5 w-3.5 text-navy-950" />
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-navy-950">
                How Lawstack works
              </span>
            </span>
            {guideOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-ink-500" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-ink-500" />
            )}
          </button>

          {guideOpen && (
            <div className="px-3 py-3">
              <p className="text-[12px] leading-[1.55] text-ink-600">
                {orientation.railBlurb}
              </p>

              <ol className="mt-3 divide-y divide-navy-950/10 border-y border-navy-950/10">
                {WORKFLOW_STAGES.map((stage) => {
                  const isOpen = selectedStage === stage.id;
                  const stageHref = getStageHref(stage.id, latestCase?.id);
                  return (
                    <li key={stage.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedStage(stage.id)}
                        aria-expanded={isOpen}
                        className={cn(
                          "flex w-full items-start gap-2.5 py-2 text-left transition-colors",
                          isOpen
                            ? "text-navy-950"
                            : "text-ink-700 hover:text-navy-950",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 font-mono text-[10px] font-medium tabular-nums",
                            isOpen ? "text-navy-950" : "text-ink-400",
                          )}
                        >
                          {stage.number}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-semibold leading-tight">
                            {stage.shortTitle}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-ink-500">
                            {stage.railSummary}
                          </span>
                        </span>
                      </button>

                      {isOpen && (
                        <div className="mb-2.5 ml-6 border-l border-navy-950/20 pl-2.5">
                          <p className="text-[11px] leading-[1.55] text-ink-600">
                            {stage.description}
                          </p>
                          <p className="mt-1.5 font-mono text-[10px] leading-snug text-ink-500">
                            <span className="uppercase tracking-[0.12em] text-navy-950">
                              Output:
                            </span>{" "}
                            {stage.outputs}
                          </p>
                          <Link
                            href={stageHref}
                            onClick={onNavigate}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-navy-950 underline decoration-navy-950/30 underline-offset-4 hover:decoration-navy-950"
                          >
                            {latestCase
                              ? `Open in ${latestCase.title.split(" (")[0]}`
                              : stage.ctaLabel}
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>

              <div className="mt-3 space-y-2">
                <p className="font-mono text-[9.5px] uppercase leading-relaxed tracking-[0.14em] text-ink-500">
                  AI intake · 12(b)(6) checks · Rule packs · PDF/DOCX
                </p>
                {caseCount === 0 && (
                  <ExampleCaseButton
                    label="Try example matter"
                    variant="secondary"
                    size="xs"
                    className="h-7 w-full justify-center rounded-md text-[11px] font-medium"
                    onSuccess={onNavigate}
                  />
                )}
              </div>
            </div>
          )}
        </section>

        {/* Configuration / Settings navigation */}
        <nav aria-label="Settings" className="space-y-0.5">
          <p className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-500">
            Configure
          </p>
          {SETTINGS_NAV.map((item) => {
            const active = isPathActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-navy-950 text-white"
                    : "text-ink-700 hover:bg-tint hover:text-navy-950",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.href === "/settings/ai" && (
                  <span
                    className={cn(
                      "font-mono text-[10px] uppercase tracking-[0.1em]",
                      active
                        ? "text-white/80"
                        : aiReady
                          ? "text-success-500"
                          : "text-gold-400",
                    )}
                  >
                    {aiReady ? "Ready" : "Setup"}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Organization identity & sign out */}
      <div className="shrink-0 border-t border-navy-950/10 bg-surface px-4 py-3.5">
        <div className="border border-navy-950/10 bg-white px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-navy-950">
              {orgName}
            </p>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-500">
              {formatRoleLabel(role)}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-500">{email}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 h-8 w-full justify-start rounded-md px-2.5 text-[12px] text-ink-600 hover:bg-tint hover:text-navy-950"
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </aside>
  );
}
