import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  caseListWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";
import {
  getPlatformDefaultProvider,
  hasPlatformAiCredentials,
  resolvePlatformAiConfig,
} from "@/lib/ai/provider";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import { pickPrimaryCase } from "@/lib/workspace/product-guide";

export interface WorkspaceSidebarContext {
  caseCount: number;
  latestCase: {
    id: string;
    title: string;
    status: string;
  } | null;
  aiReady: boolean;
  aiProviderLabel: string;
}

export function formatAiProviderLabel(provider: string): string {
  switch (provider.toLowerCase()) {
    case "openai":
      return "OpenAI";
    case "openrouter":
      return "OpenRouter";
    case "anthropic":
      return "Anthropic Claude";
    case "bedrock":
      return "AWS Bedrock";
    default:
      return provider;
  }
}

export const getWorkspaceSidebarContext = cache(
  async function getWorkspaceSidebarContext(
    session: CaseAccessSession,
  ): Promise<WorkspaceSidebarContext> {
    const organizationId = session.orgId;
    const caseWhere = caseListWhere(session);
    const envAiReady = hasPlatformAiCredentials();
    const envProvider = formatAiProviderLabel(getPlatformDefaultProvider());

    try {
      const effectiveEnvPromise = session.isSuperAdmin
        ? getEffectivePlatformEnv()
        : Promise.resolve(process.env);

      const [caseCount, recentCases, aiSetting, effectiveEnv] =
        await Promise.all([
          prisma.case.count({
            where: caseWhere,
          }),
          prisma.case.findMany({
            where: caseWhere,
            orderBy: { updatedAt: "desc" },
            take: 3,
            select: {
              id: true,
              title: true,
              status: true,
            },
          }),
          prisma.aiSetting.findUnique({
            where: { organizationId },
            select: {
              provider: true,
              model: true,
              analysisModel: true,
              draftingModel: true,
              temperature: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
          effectiveEnvPromise,
        ]);

      const latestCase = pickPrimaryCase(recentCases);
      const resolved = resolvePlatformAiConfig({
        orgRouting: aiSetting,
        env: effectiveEnv,
      });
      const aiReady = Boolean(resolved);
      const aiProviderLabel = resolved
        ? `${formatAiProviderLabel(resolved.provider)} · ${resolved.model}`
        : "Not configured";

      return {
        caseCount,
        latestCase,
        aiReady,
        aiProviderLabel,
      };
    } catch (error) {
      console.error("Workspace sidebar context load error:", error);
      return {
        caseCount: 0,
        latestCase: null,
        aiReady: envAiReady,
        aiProviderLabel: envAiReady
          ? `${envProvider} (platform env)`
          : "Not configured",
      };
    }
  },
);
