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
  FileText,
  FlaskConical,
  FolderOpen,
  Home,
  Inbox,
  LogOut,
  Plug,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { ExampleCaseButton } from "@/components/dashboard/example-case-button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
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
  isSuperAdmin?: boolean;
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
  { href: "/dashboard/intake", label: "Client intake", icon: Inbox, exact: false },
] as const;

const SETTINGS_NAV = [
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
  isSuperAdmin = false,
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
        "flex h-full w-[18.5rem] shrink-0 flex-col bg-surface",
        className,
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center justify-between px-5",
          inDrawer && "pr-12",
        )}
      >
        <Logo href="/dashboard" />
        {!inDrawer && (
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-ink-600">
            {formatOrgTypeLabel(orgType)}
          </span>
        )}
      </div>

      {/* Primary create action */}
      <div className="shrink-0 px-4 pt-1 pb-3">
        <Button
          asChild
          className="h-10 w-full justify-center rounded-xl bg-navy-950 text-[13px] font-semibold text-white shadow-xs hover:bg-navy-900"
        >
          <Link href="/dashboard/cases/new" onClick={onNavigate}>
            <Plus className="h-4 w-4" />
            New matter
          </Link>
        </Button>
      </div>

      {/* Scrollable center: Nav + Product Explainer + Settings */}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-2">
        {/* Primary navigation */}
        <nav aria-label="Workspace" className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold text-ink-400">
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
                  "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                  active
                    ? "bg-navy-950 text-white shadow-xs"
                    : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.href === "/dashboard/cases" && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                      active
                        ? "bg-white/15 text-white"
                        : "bg-tint text-ink-600",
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
              className="mt-2 flex items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-left shadow-2xs ring-1 ring-navy-950/[0.04] transition-all hover:shadow-xs"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-ink-400">
                  Resume latest
                </p>
                <p className="truncate text-[13px] font-semibold text-navy-950">
                  {latestCase.title}
                </p>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-400" />
            </Link>
          )}
        </nav>

        {/* Product Explainer Rail Module */}
        <section
          aria-label="How Lawstack works"
          className="rounded-2xl bg-white p-3.5 shadow-2xs ring-1 ring-navy-950/[0.04]"
        >
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <span className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <BookOpen className="h-3.5 w-3.5" />
              </span>
              <span className="font-heading text-[12.5px] font-semibold text-navy-950">
                How Lawstack works
              </span>
            </span>
            {guideOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-ink-400" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-ink-400" />
            )}
          </button>

          {guideOpen && (
            <div className="mt-3">
              <p className="text-[12px] leading-[1.55] text-ink-600">
                {orientation.railBlurb}
              </p>

              <ol className="mt-3 space-y-1">
                {WORKFLOW_STAGES.map((stage) => {
                  const isOpen = selectedStage === stage.id;
                  const stageHref = getStageHref(stage.id, latestCase?.id);
                  return (
                    <li
                      key={stage.id}
                      className={cn(
                        "rounded-xl transition-colors",
                        isOpen ? "bg-surface/85 p-2.5" : "px-2 py-1.5 hover:bg-surface/50",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedStage(stage.id)}
                        aria-expanded={isOpen}
                        className={cn(
                          "flex w-full items-start gap-2.5 text-left transition-colors",
                          isOpen
                            ? "text-navy-950"
                            : "text-ink-700 hover:text-navy-950",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums",
                            isOpen
                              ? "bg-navy-950 text-white"
                              : "bg-tint text-ink-500",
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
                        <div className="mt-2.5 pl-7">
                          <p className="text-[11.5px] leading-[1.55] text-ink-600">
                            {stage.description}
                          </p>
                          <p className="mt-1.5 text-[11px] leading-snug text-ink-500">
                            <span className="font-semibold text-navy-950">
                              Output:
                            </span>{" "}
                            {stage.outputs}
                          </p>
                          <Link
                            href={stageHref}
                            onClick={onNavigate}
                            className="mt-2 inline-flex max-w-full items-center gap-1 text-[11.5px] font-semibold text-brand-600 hover:underline"
                          >
                            <span className="min-w-0 truncate">
                              {latestCase
                                ? `Open in ${latestCase.title.split(" (")[0]}`
                                : stage.ctaLabel}
                            </span>
                            <ArrowRight className="h-3 w-3 shrink-0" />
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>

              <div className="mt-3 space-y-2.5">
                <p className="text-[11px] leading-relaxed text-ink-400">
                  AI intake · 12(b)(6) checks · Rule packs · PDF/DOCX
                </p>
                {caseCount === 0 && (
                  <ExampleCaseButton
                    label="Try example matter"
                    variant="secondary"
                    size="xs"
                    className="h-8 w-full justify-center rounded-xl text-[12px] font-medium"
                    onSuccess={onNavigate}
                  />
                )}
              </div>
            </div>
          )}
        </section>

        {/* Configuration / Settings navigation */}
        <nav aria-label="Settings" className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold text-ink-400">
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
                  "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                  active
                    ? "bg-navy-950 text-white shadow-xs"
                    : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Super Admin navigation — strictly hidden from non-super-admin accounts */}
        {isSuperAdmin && (
          <nav aria-label="Super Admin" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold text-ink-400">
              Admin
            </p>
            {(() => {
              const active = isPathActive(SUPER_ADMIN_PATH, true);
              return (
                <Link
                  href={SUPER_ADMIN_PATH}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    Super Admin
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                      active
                        ? "bg-white/15 text-white"
                        : aiReady
                          ? "bg-success-500/10 text-success-500"
                          : "bg-gold-400/15 text-gold-400",
                    )}
                  >
                    {aiReady ? "Ready" : "Setup"}
                  </span>
                </Link>
              );
            })()}
            {(() => {
              const evalsHref = `${SUPER_ADMIN_PATH}/evals`;
              const active = isPathActive(evalsHref, false);
              return (
                <Link
                  href={evalsHref}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <FlaskConical className="h-4 w-4 shrink-0" />
                    Evals
                  </span>
                </Link>
              );
            })()}
          </nav>
        )}
      </div>

      {/* Organization identity & sign out */}
      <div className="shrink-0 px-4 py-4">
        <div className="rounded-2xl bg-white p-3.5 shadow-2xs ring-1 ring-navy-950/[0.04]">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-navy-950">
              {orgName}
            </p>
            <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-medium text-ink-500">
              {formatRoleLabel(role)}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-ink-500">{email}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 h-9 w-full justify-start rounded-xl px-3 text-[12.5px] text-ink-600 hover:bg-white/70 hover:text-navy-950"
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </aside>
  );
}
