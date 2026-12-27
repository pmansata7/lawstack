import { getAiProviderForOrganization } from "@/lib/ai/org-provider";
import { parseCompletionJson } from "@/lib/ai/parse-completion-json";

export async function resolveOrgAiProvider(
  organizationId: string,
  preferredModel?: string | null,
) {
  return getAiProviderForOrganization(organizationId, preferredModel, "drafting");
}

export function parseAiJson(content: string): unknown {
  return parseCompletionJson<unknown>(content);
}
