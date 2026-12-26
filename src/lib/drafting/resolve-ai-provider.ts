import { getAiProviderForOrganization } from "@/lib/ai/org-provider";

export async function resolveOrgAiProvider(
  organizationId: string,
  preferredModel?: string | null,
) {
  return getAiProviderForOrganization(
    organizationId,
    preferredModel,
    "drafting",
  );
}

export function parseAiJson(content: string): unknown {
  let jsonStr = content.trim();
  if (jsonStr.startsWith("```")) {
    jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
  }
  return JSON.parse(jsonStr);
}
