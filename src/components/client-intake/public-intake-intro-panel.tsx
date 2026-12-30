"use client";

import { useState } from "react";
import { ChevronDown, Link2, Lock, ListChecks, Mic, Users } from "lucide-react";
import { ExplainerVideo } from "@/components/landing/explainer-video";

const INTAKE_VIDEO = {
  src: "/marketing/explainer-videos/lawstack-explainer-intake.mp4",
  poster: "/marketing/explainer-videos/poster-intake.jpg",
} as const;

const STEPS = [
  {
    icon: Link2,
    title: "Open your secure link",
    description:
      "No account to create. Only your firm's workspace can access what you submit.",
  },
  {
    icon: Mic,
    title: "Tell your story",
    description:
      "Use Talk or Type. Start with what happened; the welcome guide kicks off the thread.",
  },
  {
    icon: ListChecks,
    title: "Follow-ups & uploads",
    description:
      "Guided questions with a progress bar. Add documents when your firm enables uploads.",
  },
  {
    icon: Users,
    title: "Your firm reviews",
    description:
      "Answers land in your matter—not a third-party lead broker. Counsel reaches out only if needed.",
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
    <aside className={`relative min-w-0 ${className ?? ""}`}>
      <div
        aria-hidden
        className="pointer-events-none absolute -left-8 -top-20 h-56 w-[min(100%,22rem)] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(29,95,204,0.04),rgba(19,43,86,0.015)_50%,transparent_75%)] lg:-left-12"
      />

      <div className="relative space-y-7 lg:sticky lg:top-8 lg:space-y-8">
        <div className="max-w-md">
          <p className="section-kicker">Client intake</p>
          <h2 className="heading-display mt-3 text-balance text-[24px] leading-[1.12] sm:text-[28px]">
            A direct line to {firmName}
          </h2>
          <p className="mt-3 text-pretty text-[15px] leading-[1.65] text-ink-600 sm:mt-4">
            Lawstack powers this intake so your story reaches your attorneys organized—before
            anyone drafts a single paragraph.
          </p>
        </div>

        <ExplainerVideo
          src={INTAKE_VIDEO.src}
          poster={INTAKE_VIDEO.poster}
          title="How Lawstack client intake works"
          description="About 30 seconds · product overview"
          captionNote={`Your answers stay with ${firmName}—this video is only an overview.`}
          className="w-full"
        />

        <ol className="space-y-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="surface-card-lg px-4 py-4 sm:px-5 sm:py-4">
                <div className="flex gap-3.5 sm:gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-950 font-heading text-xs font-semibold tabular-nums text-white">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-navy-950">
                      <Icon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                      {step.title}
                    </p>
                    <p className="mt-1.5 text-[13px] leading-[1.55] text-ink-600">
                      {step.description}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="flex items-start gap-2.5 rounded-2xl bg-surface/90 px-4 py-3.5 text-xs leading-relaxed text-ink-600 ring-1 ring-navy-950/[0.04]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-500" aria-hidden />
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