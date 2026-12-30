"use client";

import { useState } from "react";
import { ChevronDown, Link2, Lock, ListChecks, Mic, Users } from "lucide-react";
import { ExplainerVideo } from "@/components/landing/explainer-video";
import { cn } from "@/lib/utils";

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
    description: "Use Talk or Type. Start with what happened in your own words.",
  },
  {
    icon: ListChecks,
    title: "Follow-ups & uploads",
    description:
      "Short guided questions when needed. Add documents if your firm enables uploads.",
  },
  {
    icon: Users,
    title: "Your firm reviews",
    description:
      "Answers land in your matter—not a lead broker. Counsel reaches out only if needed.",
  },
] as const;

type PublicIntakeIntroPanelProps = {
  firmName: string;
  collapsed?: boolean;
  className?: string;
  /** Dark copy for the navy left rail on desktop; light for mobile sheet. */
  variant?: "light" | "dark";
};

export function PublicIntakeIntroPanel({
  firmName,
  collapsed = false,
  className,
  variant = "light",
}: PublicIntakeIntroPanelProps) {
  const [detailsOpen, setDetailsOpen] = useState(!collapsed);
  const dark = variant === "dark";

  if (collapsed && !detailsOpen) {
    return (
      <button
        type="button"
        onClick={() => setDetailsOpen(true)}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left text-sm transition-colors",
          dark
            ? "bg-white/8 text-white/90 ring-1 ring-white/12 hover:bg-white/12"
            : "bg-white text-ink-700 ring-1 ring-navy-950/8 hover:bg-surface/60",
          className,
        )}
      >
        <span className={cn("font-semibold", dark ? "text-white" : "text-navy-950")}>
          How secure intake works
        </span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0", dark ? "text-white/60" : "text-ink-500")}
          aria-hidden
        />
      </button>
    );
  }

  return (
    <aside className={cn("relative min-w-0", className)}>
      {!dark ? (
        <div
          aria-hidden
          className="pointer-events-none absolute -left-8 -top-16 h-48 w-[min(100%,20rem)] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(29,95,204,0.05),transparent_70%)]"
        />
      ) : null}

      <div className={cn("relative space-y-6 lg:sticky lg:top-8 lg:space-y-8", dark && "text-white")}>
        <div className="max-w-md">
          <p className={cn(dark ? "text-brand-400" : "section-kicker")}>Client intake</p>
          <h2
            className={cn(
              "heading-display mt-3 text-balance text-[24px] leading-[1.12] sm:text-[28px]",
              dark && "!text-white",
            )}
          >
            A direct line to {firmName}
          </h2>
          <p
            className={cn(
              "mt-3 text-pretty text-[15px] leading-[1.65] sm:mt-4",
              dark ? "text-white/72" : "text-ink-600",
            )}
          >
            Lawstack powers this intake so your story reaches your attorneys organized—before
            anyone drafts a single paragraph.
          </p>
        </div>

        {/* Desktop navy rail skips video to keep the left column text-first; mobile light panel keeps it. */}
        {!dark ? (
          <ExplainerVideo
            src={INTAKE_VIDEO.src}
            poster={INTAKE_VIDEO.poster}
            title="How Lawstack client intake works"
            description="About 30 seconds · product overview"
            captionNote={`Your answers stay with ${firmName}—this video is only an overview.`}
            className="w-full"
          />
        ) : null}

        <ol className="space-y-2.5">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className={cn(
                  "rounded-2xl px-4 py-3.5 sm:px-5",
                  dark
                    ? "bg-white/[0.06] ring-1 ring-white/10"
                    : "surface-card-lg py-4",
                )}
              >
                <div className="flex gap-3.5">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-heading text-[11px] font-semibold tabular-nums",
                      dark ? "bg-brand-600 text-white" : "bg-navy-950 text-white",
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p
                      className={cn(
                        "flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em]",
                        dark ? "text-white" : "text-navy-950",
                      )}
                    >
                      <Icon
                        className={cn("h-4 w-4 shrink-0", dark ? "text-brand-400" : "text-brand-600")}
                        aria-hidden
                      />
                      {step.title}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-[13px] leading-[1.55]",
                        dark ? "text-white/65" : "text-ink-600",
                      )}
                    >
                      {step.description}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <p
          className={cn(
            "flex items-start gap-2.5 rounded-2xl px-4 py-3.5 text-xs leading-relaxed",
            dark
              ? "bg-white/[0.04] text-white/60 ring-1 ring-white/10"
              : "bg-surface/90 text-ink-600 ring-1 ring-navy-950/[0.04]",
          )}
        >
          <Lock
            className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", dark ? "text-brand-400" : "text-ink-500")}
            aria-hidden
          />
          Encrypted in transit. Only your firm&apos;s workspace can open this link. This is not
          legal advice—your attorneys review everything you send.
        </p>

        {collapsed ? (
          <button
            type="button"
            onClick={() => setDetailsOpen(false)}
            className={cn(
              "text-xs font-medium underline-offset-2 hover:underline",
              dark ? "text-white/50 hover:text-white/75" : "text-ink-500 hover:text-ink-700",
            )}
          >
            Hide overview
          </button>
        ) : null}
      </div>
    </aside>
  );
}