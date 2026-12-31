import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  getPlatformDefaultProvider,
  hasPlatformAiCredentials,
  resolvePlatformAiConfig,
} from "@/lib/ai/provider-config";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import type { CaseAccessSession } from "@/lib/cases/case-access";
import { formatAiProviderLabel } from "@/lib/workspace/format-ai-provider-label";

export type WorkspaceAiSummary = {
  aiReady: boolean;
  aiProviderLabel: string;
};

export const loadWorkspaceAiSummary = cache(
  async function loadWorkspaceAiSummary(
    session: CaseAccessSession,
  ): Promise<WorkspaceAiSummary> {
    const organizationId = session.orgId;
    const envAiReady = hasPlatformAiCredentials();
    const envProvider = formatAiProviderLabel(getPlatformDefaultProvider());

    try {
      const [aiSetting, effectiveEnv] = await Promise.all([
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
        getEffectivePlatformEnv(),
      ]);

      const resolved = resolvePlatformAiConfig({
        orgRouting: aiSetting,
        env: effectiveEnv,
      });
      const aiReady = Boolean(resolved);
      const aiProviderLabel = resolved
        ? `${formatAiProviderLabel(resolved.provider)} · ${resolved.model}`
        : "Not configured";

      return { aiReady, aiProviderLabel };
    } catch (error) {
      console.error("Workspace AI summary load error:", error);
      return {
        aiReady: envAiReady,
        aiProviderLabel: envAiReady
          ? `${envProvider} (platform env)`
          : "Not configured",
      };
    }
  },
);