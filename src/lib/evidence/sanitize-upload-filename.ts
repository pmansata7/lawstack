const MAX_STORAGE_FILE_NAME_LENGTH = 200;

/** Basename safe for Supabase object keys (no path segments or traversal). */
export function sanitizeEvidenceStorageFileName(original: string): string | null {
  const segment = original.split(/[/\\]/).pop() ?? "";
  const cleaned = segment.replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  if (cleaned.length > MAX_STORAGE_FILE_NAME_LENGTH) {
    return cleaned.slice(0, MAX_STORAGE_FILE_NAME_LENGTH);
  }
  return cleaned;
}

/** Folder-relative paths from browser directory uploads, segment-sanitized. */
export function sanitizeEvidenceRelativePath(relativePath: string): string | null {
  const parts = relativePath
    .split(/[/\\]/)
    .map((part) => sanitizeEvidenceStorageFileName(part))
    .filter((part): part is string => Boolean(part));
  if (parts.length === 0) return null;
  return parts.join("/");
}