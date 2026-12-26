"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Brain,
  Check,
  Circle,
  FolderOpen,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import type { OnboardingStepView } from "@/lib/onboarding/state";
import { toast } from "sonner";

type OnboardingPayload = {
  showPanel: boolean;
  steps: OnboardingStepView[];
};

const STEP_ICONS: Record<string, typeof Brain> = {
  configure_ai: Brain,
  open_matter: FolderOpen,
  build_record: Sparkles,
  run_analysis: Brain,
};

export function GettingStartedPanel({ welcome }: { welcome?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const showWelcome = welcome || searchParams.get("welcome") === "1";

  const [loading, setLoading] = useState(true);
  const [exampleLoading, setExampleLoading] = useState(false);
  const [data, setData] = useState<OnboardingPayload | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchOnboarding() {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/onboarding", {
          credentials: "same-origin",
          headers,
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error ?? "Failed to load onboarding");
        }
        if (active) {
          setData(json);
        }
      } catch (error) {
        console.error(error);
        if (active) {
          setData(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchOnboarding();
    return () => {
      active = false;
    };
  }, []);

  const dismiss = async () => {
    try {
      const headers = await getAuthFetchHeaders();
      await fetch("/api/onboarding", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ dismiss: true }),
      });
      setData((prev) => (prev ? { ...prev, showPanel: false } : prev));
    } catch {
      toast.error("Could not dismiss checklist");
    }
  };

  const loadExampleMatter = async () => {
    setExampleLoading(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/onboarding/example-case", {
        method: "POST",
        credentials: "same-origin",
        headers,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to create example");
      }
      toast.success("Example matter ready", {
        description: "Explore facts, analysis, and draft on a pre-built record.",
      });
      router.push(`/cases/${json.caseId}/facts`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load example");
    } finally {
      setExampleLoading(false);
    }
  };

  if (loading) {
    return null;
  }

  if (!data?.showPanel) {
    if (!showWelcome) return null;
    return (
      <div className="rounded-2xl bg-surface px-6 py-5">
        <p className="font-heading text-lg font-semibold tracking-[-0.02em] text-navy-950">
          Welcome to Lawstack
        </p>
        <p className="mt-1 text-sm text-ink-600">
          Open a matter from the narrative intake, or load the example case
          anytime from{" "}
          <Link
            href="/dashboard/cases/new"
            className="font-semibold text-brand-600 hover:underline"
          >
            New Matter
          </Link>
          .
        </p>
      </div>
    );
  }

  const doneCount = data.steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / data.steps.length) * 100);

  return (
    <section
      aria-label="Getting started checklist"
      className="surface-card-lg min-w-0 p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <p className="section-kicker">Workspace checklist</p>
          <h2 className="mt-1 font-heading text-[19px] font-semibold tracking-[-0.02em] text-navy-950 sm:text-[21px]">
            {showWelcome ? "Welcome — your workspace is ready" : "Finish setup"}
          </h2>
          <p className="mt-1 text-sm text-ink-600">
            Complete these steps to reach your first export-ready pleading. Most
            teams start with the example matter, then swap in a real client
            narrative.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 rounded-full text-ink-400 hover:text-navy-950"
          onClick={dismiss}
          aria-label="Dismiss getting started"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-5 space-y-5">
        <div className="flex items-center gap-3">
          <Progress value={pct} className="flex-1" />
          <span className="text-xs font-semibold tabular-nums text-ink-500">
            {doneCount}/{data.steps.length}
          </span>
        </div>

        <ol className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.steps.map((step) => {
            const Icon = STEP_ICONS[step.id] ?? Circle;
            return (
              <li
                key={step.id}
                className="flex gap-3.5 rounded-2xl bg-surface/75 p-4"
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    step.done
                      ? "bg-navy-950 text-white"
                      : "bg-white text-ink-500 shadow-2xs"
                  }`}
                >
                  {step.done ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy-950">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-ink-600">
                    {step.description}
                  </p>
                  {!step.done && step.id === "open_matter" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" className="rounded-full px-4" asChild>
                        <Link href="/dashboard/cases/new">New matter</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        type="button"
                        className="rounded-full px-4"
                        disabled={exampleLoading}
                        onClick={loadExampleMatter}
                      >
                        {exampleLoading && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        Load example matter
                      </Button>
                    </div>
                  )}
                  {!step.done &&
                    step.id !== "open_matter" &&
                    step.href.startsWith("/") && (
                      <Button
                        size="sm"
                        variant="link"
                        className="mt-1.5 h-auto p-0 text-[13px] font-semibold text-brand-600"
                        asChild
                      >
                        <Link href={step.href}>Go to step</Link>
                      </Button>
                    )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
