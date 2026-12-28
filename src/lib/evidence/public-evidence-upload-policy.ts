const BLOCKED_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "com",
  "msi",
  "dll",
  "scr",
  "ps1",
  "vbs",
  "js",
  "mjs",
  "cjs",
  "sh",
  "bash",
  "php",
  "asp",
  "aspx",
  "jsp",
  "html",
  "htm",
  "svg",
  "jar",
  "app",
  "deb",
  "rpm",
]);

const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "odt",
  "rtf",
  "txt",
  "csv",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "eml",
  "msg",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "heic",
  "heif",
  "bmp",
  "tif",
  "tiff",
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "flac",
  "mp4",
  "mov",
  "webm",
  "mkv",
  "avi",
  "m4v",
  "3gp",
]);

/** Known-safe MIME hints per extension (plus application/octet-stream when ext is allowed). */
const EXTENSION_MIME_HINTS: Record<string, readonly string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  odt: ["application/vnd.oasis.opendocument.text"],
  rtf: ["application/rtf", "text/rtf"],
  txt: ["text/plain"],
  csv: ["text/csv", "application/csv"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  eml: ["message/rfc822"],
  msg: ["application/vnd.ms-outlook", "application/octet-stream"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  heic: ["image/heic", "image/heif"],
  heif: ["image/heif"],
  bmp: ["image/bmp"],
  tif: ["image/tiff"],
  tiff: ["image/tiff"],
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav"],
  m4a: ["audio/mp4", "audio/x-m4a"],
  aac: ["audio/aac"],
  ogg: ["audio/ogg"],
  flac: ["audio/flac"],
  mp4: ["video/mp4"],
  mov: ["video/quicktime"],
  webm: ["video/webm"],
  mkv: ["video/x-matroska"],
  avi: ["video/x-msvideo"],
  m4v: ["video/x-m4v"],
  "3gp": ["video/3gpp"],
};

const GENERIC_OCTET_STREAM = "application/octet-stream";

function fileExtension(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? name;
  const match = base.toLowerCase().match(/\.([a-z0-9]{1,12})$/);
  return match?.[1] ?? "";
}

export function mimeCompatibleWithPublicEvidenceExtension(
  extension: string,
  mime: string,
): boolean {
  const ext = extension.toLowerCase();
  const normalizedMime = mime.trim().toLowerCase();
  if (!normalizedMime) return false;
  const hints = EXTENSION_MIME_HINTS[ext];
  if (!hints) return false;
  if (normalizedMime === GENERIC_OCTET_STREAM) return true;
  return hints.some(
    (hint) => normalizedMime === hint || normalizedMime.startsWith(hint),
  );
}

export function isAllowedPublicEvidenceUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): boolean {
  if (file.size <= 0) return false;

  const ext = fileExtension(file.name);
  if (!ext) return false;
  if (BLOCKED_EXTENSIONS.has(ext)) return false;
  if (!ALLOWED_EXTENSIONS.has(ext)) return false;

  return mimeCompatibleWithPublicEvidenceExtension(ext, file.type);
}

export const PUBLIC_EVIDENCE_UPLOAD_REJECTED_MESSAGE =
  "This file type is not allowed. Use PDFs, Office documents, images, audio, or video.";