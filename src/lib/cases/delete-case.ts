import { prisma } from "@/lib/prisma";
import { resolveEvidenceStoragePath } from "@/lib/evidence/resolve-storage-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function deleteCaseForOrganization(
  caseId: string,
  organizationId: string,
  options?: { preloadedEvidenceUrls?: Array<string | null> },
): Promise<boolean> {
  let evidenceUrls = options?.preloadedEvidenceUrls;
  if (!evidenceUrls) {
    const caseData = await prisma.case.findFirst({
      where: { id: caseId, organizationId },
      select: { id: true, evidence: { select: { fileUrl: true } } },
    });

    if (!caseData) {
      return false;
    }
    evidenceUrls = caseData.evidence.map((e) => e.fileUrl);
  }

  const { count } = await prisma.case.deleteMany({
    where: { id: caseId, organizationId },
  });
  if (count === 0) {
    return false;
  }

  const storagePaths = evidenceUrls
    .filter((url): url is string => Boolean(url?.trim()))
    .map((url) => resolveEvidenceStoragePath(url));

  if (storagePaths.length > 0) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.storage
        .from("evidence")
        .remove(storagePaths);
      if (error) {
        console.error("Case delete storage cleanup error:", error);
      }
    } catch (err) {
      console.error("Case delete storage cleanup failed:", err);
    }
  }

  return true;
}
