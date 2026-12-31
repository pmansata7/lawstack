import { after } from "next/server";
import {
  evidenceTitleFromFile,
  inferEvidenceType,
} from "@/lib/evidence/infer-evidence-type";
import {
  isAllowedPublicEvidenceUploadFile,
  PUBLIC_EVIDENCE_UPLOAD_REJECTED_MESSAGE,
} from "@/lib/evidence/public-evidence-upload-policy";
import type { PublicIntakeEvidenceFields } from "@/lib/client-intake/public-evidence-form";
import { persistCaseEvidenceFile } from "@/lib/evidence/persist-case-evidence-file";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { prisma } from "@/lib/prisma";
import {
  getClientIntakeLinkByToken,
  getClientIntakeLinkMetaByToken,
} from "@/lib/client-intake/validate-link";
import { clientIntakeLinkAllowsDocumentUpload } from "@/lib/client-intake/document-upload-policy";
import { ensureClientIntakeUploadMatter } from "@/lib/client-intake/intake-upload-matter";

export { clientIntakeLinkAllowsDocumentUpload } from "@/lib/client-intake/document-upload-policy";

export async function uploadClientIntakeEvidence(
  token: string,
  file: File,
  options?: PublicIntakeEvidenceFields & { relativePath?: string | null },
): Promise<
  | { ok: true; evidence: { id: string; title: string; type: string } }
  | { ok: false; error: string; status: number }
> {
  let link = await getClientIntakeLinkMetaByToken(token);
  if (!link) {
    return {
      ok: false,
      status: 404,
      error: "Document upload is not available for this link.",
    };
  }

  if (!link.caseId) {
    const fullLink = await getClientIntakeLinkByToken(token);
    if (!fullLink) {
      return {
        ok: false,
        status: 404,
        error: "Document upload is not available for this link.",
      };
    }
    const provisioned = await ensureClientIntakeUploadMatter(fullLink);
    if (!provisioned.ok) {
      return {
        ok: false,
        status: provisioned.reason === "contact" ? 400 : 503,
        error:
          provisioned.reason === "contact"
            ? "Save your name, email, and phone before uploading documents."
            : "Document upload is temporarily unavailable.",
      };
    }
    link = await getClientIntakeLinkMetaByToken(token);
    if (!link) {
      return {
        ok: false,
        status: 404,
        error: "Document upload is not available for this link.",
      };
    }
  }

  if (!clientIntakeLinkAllowsDocumentUpload(link)) {
    return {
      ok: false,
      status: 404,
      error: "Document upload is not available for this link.",
    };
  }

  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Document upload is temporarily unavailable.",
    };
  }

  if (
    !isAllowedPublicEvidenceUploadFile({
      name: file.name,
      type: file.type,
      size: file.size,
    })
  ) {
    return {
      ok: false,
      status: 415,
      error: PUBLIC_EVIDENCE_UPLOAD_REJECTED_MESSAGE,
    };
  }

  const title = options?.title?.trim() || evidenceTitleFromFile(file);
  const type = options?.type ?? inferEvidenceType(file);

  const supabase = createSupabaseAdminClient();
  const result = await persistCaseEvidenceFile({
    organizationId: link.organizationId,
    caseId: link.caseId,
    file,
    title,
    type,
    relativePath: options?.relativePath,
    metadata: {
      source: "client_intake_link",
      clientIntakeLinkId: link.id,
    },
    supabase,
  });

  if (!result.ok) {
    return result;
  }

  const touchLastAccessed = () =>
    prisma.clientIntakeLink
      .update({
        where: { id: link.id },
        data: { lastAccessedAt: new Date() },
        select: { id: true },
      })
      .catch(() => {});
  try {
    after(touchLastAccessed);
  } catch {
    void touchLastAccessed();
  }

  return {
    ok: true,
    evidence: {
      id: result.evidence.id,
      title: result.evidence.title,
      type: result.evidence.type,
    },
  };
}