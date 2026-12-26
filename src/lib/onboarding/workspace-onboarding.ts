import { prisma } from "@/lib/prisma";
import { getEffectivePlatformAiConfig } from "@/lib/ai/platform-config";
import { resolveEffectiveAiSelection } from "@/lib/ai/platform-config-core";
import {
  buildOnboardingSteps,
  onboardingComplete,
  parseOnboardingProgress,
  type OnboardingProgress,
  type OnboardingStepView,
} from "@/lib/onboarding/state";

export async function getWorkspaceOnboarding(
  userId: string,
  organizationId: string,
  context?: { orgType?: string; role?: string; isSuperAdmin?: boolean },
): Promise<{
  progress: OnboardingProgress;
  steps: OnboardingStepView[];
  showPanel: boolean;
}> {
  const member = await prisma.orgMember.findFirst({
    where: { userId, organizationId },
    select: { onboarding: true },
  });

  const progress = parseOnboardingProgress(member?.onboarding);

  const [aiSetting, platformConfig, caseAgg, orgCases] = await Promise.all([
    prisma.aiSetting.findUnique({
      where: { organizationId },
      select: {
        provider: true,
        model: true,
        analysisModel: true,
        draftingModel: true,
        temperature: true,
        apiKey: true,
        granolaApiKey: true,
      },
    }),
    getEffectivePlatformAiConfig(),
    prisma.case.aggregate({
      where: { organizationId },
      _count: { id: true },
    }),
    prisma.case.findMany({
      where: { organizationId },
      select: {
        id: true,
        _count: {
          select: {
            facts: true,
            evidence: true,
            analyses: true,
          },
        },
      },
      take: 50,
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const aiReady = Boolean(
    resolveEffectiveAiSelection({
      orgSetting: aiSetting,
      platformConfig,
    }),
  );
  const caseCount = caseAgg._count.id;
  const hasFactsOrEvidence = orgCases.some(
    (c) => c._count.facts > 0 || c._count.evidence > 0,
  );
  const hasAnalysis = orgCases.some((c) => c._count.analyses > 0);

  const steps = buildOnboardingSteps({
    aiReady,
    caseCount,
    hasFactsOrEvidence,
    hasAnalysis,
    manualSteps: progress.manualSteps,
    orgType: context?.orgType,
    role: context?.role,
    isSuperAdmin: context?.isSuperAdmin,
  });

  const primaryCaseId = orgCases[0]?.id;
  if (primaryCaseId) {
    const factsHref = `/cases/${primaryCaseId}/facts`;
    const analysisHref = `/cases/${primaryCaseId}/analysis`;
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].id === "build_record") {
        steps[i] = { ...steps[i], href: factsHref };
      } else if (steps[i].id === "run_analysis") {
        steps[i] = { ...steps[i], href: analysisHref };
      }
    }
  }

  const showPanel =
    !progress.dismissedAt && !onboardingComplete(steps);

  return { progress, steps, showPanel };
}

export async function updateWorkspaceOnboarding(
  userId: string,
  organizationId: string,
  patch: {
    dismiss?: boolean;
    markStep?: keyof OnboardingProgress["manualSteps"];
  },
): Promise<OnboardingProgress> {
  const member = await prisma.orgMember.findFirst({
    where: { userId, organizationId },
    select: { id: true, onboarding: true },
  });

  if (!member) {
    throw new Error("Organization membership not found");
  }

  const current = parseOnboardingProgress(member.onboarding);
  const next: OnboardingProgress = {
    dismissedAt: patch.dismiss
      ? new Date().toISOString()
      : current.dismissedAt,
    manualSteps: { ...current.manualSteps },
  };

  if (patch.markStep) {
    next.manualSteps[patch.markStep] = true;
  }

  await prisma.orgMember.update({
    where: { id: member.id },
    data: { onboarding: next },
  });

  return next;
}
