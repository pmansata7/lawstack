"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  FileText,
  FlaskConical,
  FolderOpen,
  Home,
  Inbox,
  LogOut,
  Mail,
  Plug,
  Plus,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { isOrgAdminRole } from "@/lib/auth/roles";
import {
  formatCaseStatusLabel,
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
} from "@/lib/workspace/product-guide";
import { useWorkspaceAiSummary } from "@/components/dashboard/use-workspace-org-metrics";
import { useWorkspaceSidebarClientHints } from "@/components/dashboard/use-workspace-sidebar-client-hints";

export interface DashboardSidebarProps {
  orgId: string;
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
  inDrawer?: boolean;
  onNavigate?: () => void;
  className?: string;
  /** When true, matter count / resume come from client list caches (home / matters APIs). */
  deferCaseSummary?: boolean;
}

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Home", icon: Home, exact: true },
  { href: "/dashboard/cases", label: "Matters", icon: FolderOpen, exact: false },
  { href: "/dashboard/intake", label: "Client intakes", icon: Inbox, exact: false },
] as const;

const ORGANIZATION_NAV = [
  { href: "/settings", label: "General & Intake", icon: Building2, exact: true },
  {
    href: "/settings/team",
    label: "Team & Access",
    icon: Users,
    exact: false,
  },
  {
    href: "/settings/templates",
    label: "Firm Templates",
    icon: FileText,
    exact: false,
  },
  {
    href: "/settings/analytics",
    label: "Analytics",
    icon: BarChart3,
    exact: false,
  },
] as const;

const ACCOUNT_NAV = [
  {
    href: "/settings/account",
    label: "My Account",
    icon: User,
    exact: false,
  },
  {
    href: "/settings/integrations",
    label: "Integrations",
    icon: Plug,
    exact: false,
  },
] as const;

export function DashboardSidebar({
  orgId,
  orgName,
  orgType,
  email,
  role = "ATTORNEY",
  isSuperAdmin = false,
  caseCount = 0,
  latestCase = null,
  inDrawer = false,
  onNavigate,
  className,
  deferCaseSummary = false,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const clientCaseHints = useWorkspaceSidebarClientHints(
    orgId,
    orgName,
    deferCaseSummary,
  );
  const resolvedCaseCount = deferCaseSummary
    ? (clientCaseHints?.caseCount ?? caseCount)
    : caseCount;
  const resolvedLatestCase = deferCaseSummary
    ? (clientCaseHints?.latestCase ?? latestCase)
    : latestCase;
  const { aiReady, loaded: aiLoaded } = useWorkspaceAiSummary(
    orgId,
    isSuperAdmin,
  );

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

  const isLatestCaseActive = resolvedLatestCase
    ? pathname === `/cases/${resolvedLatestCase.id}` ||
      pathname.startsWith(`/cases/${resolvedLatestCase.id}/`)
    : false;

  const isDashboardHome = pathname === "/dashboard" || pathname === "/dashboard/";

  return (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "flex h-full w-[17.5rem] shrink-0 flex-col border-r border-white/10 bg-navy-950 text-white",
        className,
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex h-15 shrink-0 items-center justify-between px-5",
          inDrawer && "pr-12",
        )}
      >
        <Logo href="/dashboard" ground="dark" />
        {!inDrawer && (
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/70">
            {formatOrgTypeLabel(orgType)}
          </span>
        )}
      </div>

      {/* Primary create action */}
      <div className="shrink-0 px-4 pt-0.5 pb-2.5">
        <Button
          asChild
          className="h-9.5 w-full justify-center rounded-lg bg-white text-[13px] font-semibold text-navy-950 shadow-xs hover:bg-brand-50"
        >
          <Link href="/dashboard/cases/new" onClick={onNavigate}>
            <Plus className="h-4 w-4" />
            New matter
          </Link>
        </Button>
      </div>

      {/* Scrollable center: Scoped Navigation */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-1.5">
        {/* Primary Workspace navigation */}
        <nav aria-label="Workspace" className="space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold text-white/45">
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
                  "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                  active
                    ? "bg-white text-navy-950 shadow-xs"
                    : "text-white/80 hover:bg-white/10 hover:text-white",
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
                        ? "bg-navy-950/15 text-navy-950"
                        : "bg-white/10 text-white/80",
                    )}
                  >
                    {resolvedCaseCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Active / recent matter shortcut — hidden on the dashboard home */}
        {resolvedLatestCase && !isDashboardHome && (
          <nav aria-label="Continue matter" className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold text-white/45">
              Continue
            </p>
            <Link
              href={getCaseResumeHref(
                resolvedLatestCase.id,
                resolvedLatestCase.status,
              )}
              onClick={onNavigate}
              title={resolvedLatestCase.title}
              aria-current={isLatestCaseActive ? "page" : undefined}
              className={cn(
                "group flex items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150",
                isLatestCaseActive
                  ? "bg-white text-navy-950 shadow-xs"
                  : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors",
                  isLatestCaseActive
                    ? "bg-navy-950/10 text-navy-950"
                    : "bg-white/10 text-brand-200 group-hover:bg-white/15",
                )}
              >
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-[13px] font-medium leading-snug",
                    isLatestCaseActive ? "text-navy-950" : "text-white",
                  )}
                >
                  {resolvedLatestCase.title}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-[11px] leading-tight",
                    isLatestCaseActive ? "text-navy-950/70" : "text-white/55",
                  )}
                >
                  {formatCaseStatusLabel(resolvedLatestCase.status)}
                </span>
              </span>
            </Link>
          </nav>
        )}

        {/* Organization-scoped settings */}
        <nav aria-label="Organization settings" className="space-y-0.5">
          <p
            className="truncate px-3 pb-1 text-[11px] font-semibold text-white/45"
            title={`Organization settings for ${orgName}`}
          >
            Organization · {orgName}
          </p>
          {ORGANIZATION_NAV.map((item) => {
            const active = isPathActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                  active
                    ? "bg-white text-navy-950 shadow-xs"
                    : "text-white/80 hover:bg-white/10 hover:text-white",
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

        {/* Per-user Account settings */}
        <nav aria-label="Your account settings" className="space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold text-white/45">
            Your Account
          </p>
          {ACCOUNT_NAV.map((item) => {
            const active = isPathActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                  active
                    ? "bg-white text-navy-950 shadow-xs"
                    : "text-white/80 hover:bg-white/10 hover:text-white",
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

        {/* Platform Admin navigation — strictly hidden from non-super-admin accounts */}
        {isSuperAdmin && (
          <nav aria-label="Platform Admin" className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold text-white/45">
              Platform Admin
            </p>
            {(() => {
              const active = isPathActive(SUPER_ADMIN_PATH, true);
              return (
                <Link
                  href={SUPER_ADMIN_PATH}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                    active
                      ? "bg-white text-navy-950 shadow-xs"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    Keys &amp; AI Routing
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
                    {!aiLoaded ? "…" : aiReady ? "Ready" : "Setup"}
                  </span>
                </Link>
              );
            })()}
            {(() => {
              const orgsHref = `${SUPER_ADMIN_PATH}/organizations`;
              const active = isPathActive(orgsHref, false);
              return (
                <Link
                  href={orgsHref}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                    active
                      ? "bg-white text-navy-950 shadow-xs"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 shrink-0" />
                    Users &amp; Orgs
                  </span>
                </Link>
              );
            })()}
            {(() => {
              const emailsHref = `${SUPER_ADMIN_PATH}/emails`;
              const active = isPathActive(emailsHref, false);
              return (
                <Link
                  href={emailsHref}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                    active
                      ? "bg-white text-navy-950 shadow-xs"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Mail className="h-4 w-4 shrink-0" />
                    Emails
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
                    "flex items-center justify-between rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                    active
                      ? "bg-white text-navy-950 shadow-xs"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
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

      {/* Account identity & sign out */}
      <div className="shrink-0 border-t border-white/10 px-4 py-3">
        <Link
          href="/settings/account"
          prefetch
          onClick={onNavigate}
          className="block rounded-xl bg-white/8 px-3 py-2.5 ring-1 ring-white/10 transition-colors duration-150 hover:bg-white/12"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-white">
              {orgName}
            </p>
            <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-white/65">
              {isSuperAdmin
                ? "Super Admin"
                : isOrgAdminRole(role)
                  ? "Org Admin"
                  : formatRoleLabel(role)}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-white/55">{email}</p>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          className="mt-1.5 h-8.5 w-full justify-start rounded-lg px-3 text-[12.5px] text-white/70 hover:bg-white/10 hover:text-white"
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </aside>
  );
}
