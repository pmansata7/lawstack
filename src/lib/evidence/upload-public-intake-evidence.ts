import {
  evidenceTitleFromFile,
  inferEvidenceType,
} from "@/lib/evidence/infer-evidence-type";
import { intakeAccessFetch } from "@/lib/client-intake/intake-access-client";

export type PublicIntakeUploadedEvidence = {
  id: string;
  title: string;
  type: string;
};

export async function uploadPublicIntakeEvidence(
  token: string,
  file: File,
  options?: { title?: string; type?: string },
): Promise<PublicIntakeUploadedEvidence> {
  const relativePath =
    "webkitRelativePath" in file &&
    typeof file.webkitRelativePath === "string" &&
    file.webkitRelativePath.length > 0
      ? file.webkitRelativePath
      : undefined;

  const formData = new FormData();
  formData.append("file", file);
  formData.append("title", options?.title ?? evidenceTitleFromFile(file));
  formData.append("type", options?.type ?? inferEvidenceType(file));
  if (relativePath) {
    formData.append("relativePath", relativePath);
  }

  const res = await intakeAccessFetch(token, `/api/public/intake/${token}/evidence`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      typeof err.error === "string" ? err.error : "Upload failed",
    );
  }

  const { evidence } = (await res.json()) as {
    evidence: PublicIntakeUploadedEvidence;
  };
  return evidence;
}