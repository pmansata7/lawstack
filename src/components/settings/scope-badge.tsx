import { Building2, FolderOpen, Globe, User } from "lucide-react";
import { cn } from "@/lib/utils";

export type SettingScope = "user" | "organization" | "matter" | "platform";

const SCOPE_META: Record<
  SettingScope,
  {
    defaultLabel: string;
    icon: typeof User;
    className: string;
  }
> = {
  user: {
    defaultLabel: "Personal · Only you",
    icon: User,
    className: "bg-brand-50 text-brand-700 ring-1 ring-brand-600/15",
  },
  organization: {
    defaultLabel: "Organization",
    icon: Building2,
    className: "bg-surface text-navy-950 ring-1 ring-navy-950/10",
  },
  matter: {
    defaultLabel: "Per matter",
    icon: FolderOpen,
    className: "bg-surface/80 text-ink-700 ring-1 ring-navy-950/8",
  },
  platform: {
    defaultLabel: "Platform · All of Lawstack",
    icon: Globe,
    className: "bg-navy-950 text-white",
  },
};

export interface ScopeBadgeProps {
  scope: SettingScope;
  /** Optional entity name appended after a middle dot, e.g. org name or email. */
  detail?: string | null;
  /** Optional custom label overriding the default scope text. */
  label?: string;
  className?: string;
}

export function ScopeBadge({
  scope,
  detail,
  label,
  className,
}: ScopeBadgeProps) {
  const meta = SCOPE_META[scope];
  const Icon = meta.icon;
  const text = label
    ? label
    : detail
      ? `${meta.defaultLabel} · ${detail}`
      : meta.defaultLabel;

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight",
        meta.className,
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{text}</span>
    </span>
  );
}
