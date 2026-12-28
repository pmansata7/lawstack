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

const ALLOWED_MIME_PREFIXES = [
  "application/pdf",
  "text/",
  "image/",
  "audio/",
  "video/",
  "application/msword",
  "application/vnd.",
  "application/rtf",
  "message/",
];

function fileExtension(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? name;
  const match = base.toLowerCase().match(/\.([a-z0-9]{1,12})$/);
  return match?.[1] ?? "";
}

export function isAllowedPublicEvidenceUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): boolean {
  if (file.size <= 0) return false;
  const ext = fileExtension(file.name);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) return false;
  if (ext && ALLOWED_EXTENSIONS.has(ext)) return true;

  const mime = file.type.trim().toLowerCase();
  if (mime.length > 0) {
    return ALLOWED_MIME_PREFIXES.some(
      (prefix) => mime === prefix || mime.startsWith(prefix),
    );
  }

  return false;
}

export const PUBLIC_EVIDENCE_UPLOAD_REJECTED_MESSAGE =
  "This file type is not allowed. Use PDFs, Office documents, images, audio, or video.";