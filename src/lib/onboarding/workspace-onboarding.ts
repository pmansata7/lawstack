import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { hasPlatformAiCredentials } from "@/lib/ai/provider-config";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import {
  buildOnboardingSteps,
  onboardingComplete,
  parseOnboardingProgress,
  type OnboardingProgress,
  type OnboardingStepView,
} from "@/lib/onboarding/state";

import { caseListWhere, type CaseAccessSession } from "@/lib/cases/case-access";
import { pickPrimaryCase } from "@/lib/workspace/product-guide";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";

export const getWorkspaceOnboarding = cache(async function getWorkspaceOnboarding(
  session: CaseAccessSession,
  context?: { orgType?: string; role?: string; isSuperAdmin?: boolean },
): Promise<{
  progress: OnboardingProgress;
  steps: OnboardingStepView[];
  showPanel: boolean;
}> {
  const member = await prisma.orgMember.findFirst({
    where: { userId: session.id, organizationId: session.orgId },
    select: { onboarding: true },
  });

  const progress = parseOnboardingProgress(member?.onboarding);
  const caseWhere = caseListWhere(session);

  const [
    caseCount,
    latestCase,
    hasFact,
    hasEvidence,
    hasAnalysisRow,
    effectiveEnv,
  ] = await Promise.all([
    getAccessibleCaseCount(session),
    prisma.case.findFirst({
      where: caseWhere,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, status: true },
    }),
    prisma.fact.findFirst({
      where: { case: caseWhere },
      select: { id: true },
    }),
    prisma.evidence.findFirst({
      where: { case: caseWhere },
      select: { id: true },
    }),
    prisma.legalAnalysis.findFirst({
      where: { case: caseWhere },
      select: { id: true },
    }),
    getEffectivePlatformEnv(),
  ]);

  const aiReady = hasPlatformAiCredentials(effectiveEnv);
  const hasFactsOrEvidence = Boolean(hasFact ?? hasEvidence);
  const hasAnalysis = Boolean(hasAnalysisRow);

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

  const primaryCaseId = latestCase ? pickPrimaryCase([latestCase])?.id : undefined;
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
});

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
  const nextDismissedAt =
    patch.dismiss === true
      ? new Date().toISOString()
      : patch.dismiss === false
        ? null
        : current.dismissedAt;

  const next: OnboardingProgress = {
    dismissedAt: nextDismissedAt,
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
