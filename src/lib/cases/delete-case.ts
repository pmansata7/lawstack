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

  const storagePaths = evidenceUrls
    .filter((url): url is string => Boolean(url?.trim()))
    .map((url) => resolveEvidenceStoragePath(url));

  const cleanupStorage = async () => {
    if (storagePaths.length === 0) return;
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
  };

  await Promise.all([
    cleanupStorage(),
    prisma.case.delete({ where: { id: caseId } }),
  ]);
  return true;
}
