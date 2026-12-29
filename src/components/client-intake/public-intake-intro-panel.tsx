"use client";

import { useState } from "react";
import { ChevronDown, Lock, Mic, FileText, Users } from "lucide-react";
import { ExplainerVideo } from "@/components/landing/explainer-video";

const INTAKE_VIDEO = {
  src: "/marketing/explainer-videos/lawstack-explainer-intake.mp4",
  poster: "/marketing/explainer-videos/poster-intake.jpg",
} as const;

const STEPS = [
  {
    icon: Mic,
    title: "Share your story",
    description:
      "Talk or type what happened. No account, no call queue—just you and this form.",
  },
  {
    icon: FileText,
    title: "Add what you have",
    description:
      "Dates, names, amounts, and documents help your team build the record faster.",
  },
  {
    icon: Users,
    title: "Your firm takes it from here",
    description:
      "Answers go straight to your legal team for this matter—not a third-party lead broker.",
  },
] as const;

type PublicIntakeIntroPanelProps = {
  firmName: string;
  collapsed?: boolean;
  className?: string;
};

export function PublicIntakeIntroPanel({
  firmName,
  collapsed = false,
  className,
}: PublicIntakeIntroPanelProps) {
  const [detailsOpen, setDetailsOpen] = useState(!collapsed);

  if (collapsed && !detailsOpen) {
    return (
      <button
        type="button"
        onClick={() => setDetailsOpen(true)}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border border-navy-950/10 bg-paper px-4 py-3 text-left text-sm text-ink-700 transition-colors hover:bg-navy-950/[0.03] ${className ?? ""}`}
      >
        <span className="font-medium text-navy-950">How secure intake works</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-500" aria-hidden />
      </button>
    );
  }

  return (
    <aside className={className}>
      <div className="space-y-6 lg:sticky lg:top-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">
            Client intake
          </p>
          <h2 className="mt-2 font-heading text-[22px] font-semibold leading-snug tracking-[-0.02em] text-navy-950 sm:text-[26px]">
            A direct line to {firmName}
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-700">
            Lawstack powers this intake so your story reaches your attorneys organized—before
            anyone drafts a single paragraph.
          </p>
        </div>

        <ExplainerVideo
          src={INTAKE_VIDEO.src}
          poster={INTAKE_VIDEO.poster}
          title="How Lawstack client intake works"
          description="About 30 seconds · private to your firm"
          className="w-full"
        />

        <ol className="space-y-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="flex gap-3 rounded-xl border border-navy-950/8 bg-white px-4 py-3.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-950 text-[11px] font-semibold tabular-nums text-white">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-navy-950">
                    <Icon className="h-3.5 w-3.5 text-ink-500" aria-hidden />
                    {step.title}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Encrypted in transit. Only your firm&apos;s workspace can open this link. This is not
          legal advice—your attorneys review everything you send.
        </p>

        {collapsed ? (
          <button
            type="button"
            onClick={() => setDetailsOpen(false)}
            className="text-xs font-medium text-ink-500 underline-offset-2 hover:text-ink-700 hover:underline"
          >
            Hide overview
          </button>
        ) : null}
      </div>
    </aside>
  );
}