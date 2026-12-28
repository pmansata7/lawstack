/** Per-file limit for matter evidence uploads (staff and client intake). */
export const MAX_EVIDENCE_UPLOAD_BYTES = 50 * 1024 * 1024;

export function evidenceUploadTooLarge(fileSize: number): boolean {
  return fileSize > MAX_EVIDENCE_UPLOAD_BYTES;
}

export function formatEvidenceUploadLimit(): string {
  return "50 MB";
}