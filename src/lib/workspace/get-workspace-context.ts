import { cache } from "react";
import { prisma } from "@/lib/prisma";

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

function hasEnvAiCredentials(): boolean {
  const provider = process.env.AI_PROVIDER ?? "openai";
  if (provider === "bedrock") {
    return Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY,
    );
  }
  return Boolean(
    process.env.OPENAI_API_KEY ??
      process.env.OPENROUTER_API_KEY ??
      process.env.ANTHROPIC_API_KEY,
  );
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
  const envAiReady = hasEnvAiCredentials();
  const envProvider = formatAiProviderLabel(
    process.env.AI_PROVIDER ?? "openai",
  );

  try {
    const [caseCount, latestCase, aiSetting] = await Promise.all([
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
          apiKey: true,
        },
      }),
    ]);

    const hasOrgKey = Boolean(aiSetting?.apiKey);
    const aiReady = hasOrgKey || envAiReady;
    const aiProviderLabel = hasOrgKey
      ? `${formatAiProviderLabel(aiSetting?.provider ?? "openai")}${aiSetting?.model ? ` · ${aiSetting.model}` : ""}`
      : envAiReady
        ? `${envProvider} (workspace env)`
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
        ? `${envProvider} (workspace env)`
        : "Not configured",
    };
  }
});
