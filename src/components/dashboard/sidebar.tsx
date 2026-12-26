"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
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
  formatOrgTypeLabel,
  formatRoleLabel,
  getCaseResumeHref,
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
      aria-label="Workspace navigation"
      className={cn(
        "flex h-full w-[17.5rem] shrink-0 flex-col bg-surface",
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

      {/* Scrollable center: Scoped Navigation */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-2">
        {/* Primary Workspace navigation */}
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

        {/* Organization-scoped settings */}
        <nav aria-label="Organization settings" className="space-y-1">
          <p
            className="truncate px-3 pb-1 text-[11px] font-semibold text-ink-400"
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

        {/* Per-user Account settings */}
        <nav aria-label="Your account settings" className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold text-ink-400">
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

        {/* Platform Admin navigation — strictly hidden from non-super-admin accounts */}
        {isSuperAdmin && (
          <nav aria-label="Platform Admin" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold text-ink-400">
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
                    "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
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
                    {aiReady ? "Ready" : "Setup"}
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
                    "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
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
                    "flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all",
                    active
                      ? "bg-navy-950 text-white shadow-xs"
                      : "text-ink-700 hover:bg-white/70 hover:text-navy-950",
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

      {/* Account identity & sign out */}
      <div className="shrink-0 px-4 py-4">
        <Link
          href="/settings/account"
          onClick={onNavigate}
          className="block rounded-2xl bg-white p-3.5 shadow-2xs ring-1 ring-navy-950/[0.04] transition-all hover:shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-navy-950">
              {orgName}
            </p>
            <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-medium text-ink-500">
              {isSuperAdmin
                ? "Super Admin"
                : isOrgAdminRole(role)
                  ? "Org Admin"
                  : formatRoleLabel(role)}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-ink-500">{email}</p>
        </Link>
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
