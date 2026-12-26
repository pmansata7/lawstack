import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { getEffectivePlatformAiConfig } from "@/lib/ai/platform-config";
import { resolveEffectiveAiSelection } from "@/lib/ai/platform-config-core";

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
    organizationId: string,
  ): Promise<WorkspaceSidebarContext> {
    try {
      const [caseCount, latestCase, aiSetting, platformConfig] =
        await Promise.all([
          prisma.case.count({
            where: { organizationId },
          }),
          prisma.case.findFirst({
            where: { organizationId },
            orderBy: { updatedAt: "desc" },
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
              apiKey: true,
              granolaApiKey: true,
            },
          }),
          getEffectivePlatformAiConfig(),
        ]);

      const resolved = resolveEffectiveAiSelection({
        orgSetting: aiSetting,
        platformConfig,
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
        aiReady: false,
        aiProviderLabel: "Not configured",
      };
    }
  },
);
