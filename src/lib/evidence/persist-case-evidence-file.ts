import type { SupabaseClient } from "@supabase/supabase-js";
import type { EvidenceType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  evidenceUploadTooLarge,
  formatEvidenceUploadLimit,
} from "@/lib/evidence/evidence-upload-limits";
import {
  sanitizeEvidenceRelativePath,
  sanitizeEvidenceStorageFileName,
} from "@/lib/evidence/sanitize-upload-filename";

export type PersistCaseEvidenceInput = {
  organizationId: string;
  caseId: string;
  file: File;
  title: string;
  type: string;
  relativePath?: string | null;
  metadata?: Record<string, unknown>;
  supabase: SupabaseClient;
  /** Only set true when caller has already verified org/case access via caseByIdWhere. */
  skipCaseCheck?: boolean;
};

export type PersistedCaseEvidence = {
  id: string;
  title: string;
  type: string;
  fileName: string | null;
  fileUrl: string | null;
};

export async function persistCaseEvidenceFile(
  input: PersistCaseEvidenceInput,
): Promise<{ ok: true; evidence: PersistedCaseEvidence } | { ok: false; error: string; status: number }> {
  if (evidenceUploadTooLarge(input.file.size)) {
    return {
      ok: false,
      status: 413,
      error: `Each file must be ${formatEvidenceUploadLimit()} or smaller.`,
    };
  }

  const relativePath =
    input.relativePath && input.relativePath.trim().length > 0
      ? sanitizeEvidenceRelativePath(input.relativePath.trim())
      : null;

  const safeFileName = sanitizeEvidenceStorageFileName(input.file.name);
  if (!safeFileName) {
    return {
      ok: false,
      status: 400,
      error: "This file name is not allowed.",
    };
  }

  if (!input.skipCaseCheck) {
    const matter = await prisma.case.findFirst({
      where: { id: input.caseId, organizationId: input.organizationId },
      select: { id: true },
    });
    if (!matter) {
      return { ok: false, status: 404, error: "Matter not found." };
    }
  }

  const filePath = `${input.organizationId}/${input.caseId}/${Date.now()}-${safeFileName}`;

  const { data: uploadData, error: uploadError } = await input.supabase.storage
    .from("evidence")
    .upload(filePath, input.file, {
      contentType: input.file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    console.error("Storage error:", uploadError);
    return {
      ok: false,
      status: 503,
      error: "Could not store this file. Try again in a moment.",
    };
  }

  const { data: urlData } = input.supabase.storage.from("evidence").getPublicUrl(filePath);

  const evidenceType = (input.type ?? "DOCUMENT") as EvidenceType;
  const mergedMetadata =
    input.metadata || relativePath
      ? {
          ...(relativePath ? { relativePath } : {}),
          ...(input.metadata ?? {}),
        }
      : undefined;

  const evidence = await prisma.evidence.create({
    data: {
      caseId: input.caseId,
      type: evidenceType,
      title: input.title,
      fileUrl: uploadData?.path ?? urlData?.publicUrl ?? null,
      fileName: relativePath ?? safeFileName,
      fileSize: input.file.size,
      mimeType: input.file.type || null,
      metadata: mergedMetadata,
    },
    select: {
      id: true,
      title: true,
      type: true,
      fileName: true,
      fileUrl: true,
    },
  });

  return { ok: true, evidence };
}