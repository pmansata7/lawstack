"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, KeyRound, Mail, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";

const ADMIN_TABS = [
  {
    href: SUPER_ADMIN_PATH,
    label: "Platform Keys & AI",
    icon: KeyRound,
    exact: true,
  },
  {
    href: `${SUPER_ADMIN_PATH}/organizations`,
    label: "Users & Orgs",
    icon: Users,
    exact: false,
  },
  {
    href: `${SUPER_ADMIN_PATH}/emails`,
    label: "Emails",
    icon: Mail,
    exact: false,
  },
  {
    href: `${SUPER_ADMIN_PATH}/evals`,
    label: "Evals",
    icon: FlaskConical,
    exact: false,
  },
] as const;

export function AdminSubNav() {
  const pathname = usePathname();

  return (
    <div className="border-b border-navy-950/[0.06] bg-paper px-4 sm:px-8">
      <nav
        aria-label="Admin sections"
        className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto py-2.5"
      >
        {ADMIN_TABS.map((tab) => {
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150",
                active
                  ? "bg-navy-950 text-white shadow-xs"
                  : "text-ink-600 hover:bg-surface hover:text-navy-950",
              )}
            >
              <tab.icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
