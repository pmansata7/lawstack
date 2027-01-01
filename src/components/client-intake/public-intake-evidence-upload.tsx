"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { collectFilesFromDataTransfer } from "@/lib/evidence/collect-drop-files";
import { uploadPublicIntakeEvidence } from "@/lib/evidence/upload-public-intake-evidence";
import { formatEvidenceUploadLimit } from "@/lib/evidence/evidence-upload-limits";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

export type UploadedIntakeDocumentItem = {
  id: string;
  title: string;
  createdAt?: string;
};

type PublicIntakeEvidenceUploadProps = {
  token: string;
  className?: string;
  variant?: "default" | "complete";
  initialUploadedDocuments?: UploadedIntakeDocumentItem[];
  onUploaded?: () => void;
};

function mergeUploadedDocuments(
  incoming: UploadedIntakeDocumentItem[],
  existing: UploadedIntakeDocumentItem[],
): UploadedIntakeDocumentItem[] {
  const seen = new Set<string>();
  const merged: UploadedIntakeDocumentItem[] = [];
  for (const item of [...incoming, ...existing]) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

export function PublicIntakeEvidenceUpload({
  token,
  className,
  variant = "default",
  initialUploadedDocuments,
  onUploaded,
}: PublicIntakeEvidenceUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [sessionUploadedDocs, setSessionUploadedDocs] = useState<
    UploadedIntakeDocumentItem[]
  >([]);

  const uploadedDocs = useMemo(
    () => mergeUploadedDocuments(sessionUploadedDocs, initialUploadedDocuments ?? []),
    [sessionUploadedDocs, initialUploadedDocuments],
  );

  const uploadFiles = useCallback(
    async (files: File[]) => {
      const toUpload = files.filter((f) => f.size > 0 || f.name);
      if (toUpload.length === 0) {
        toast.error("No files to upload");
        return;
      }

      setUploading(true);
      setProgress({ done: 0, total: toUpload.length });

      let succeeded = 0;
      let completed = 0;
      const failures: string[] = [];
      const newDocs: UploadedIntakeDocumentItem[] = [];

      const UPLOAD_CONCURRENCY = 3;
      let cursor = 0;
      const workers = Math.min(UPLOAD_CONCURRENCY, toUpload.length);

      await Promise.all(
        Array.from({ length: workers }, async () => {
          while (cursor < toUpload.length) {
            const file = toUpload[cursor++];
            try {
              const evidence = await uploadPublicIntakeEvidence(token, file);
              succeeded++;
              newDocs.push({ id: evidence.id, title: evidence.title });
            } catch (err) {
              const label =
                ("webkitRelativePath" in file &&
                  file.webkitRelativePath &&
                  String(file.webkitRelativePath)) ||
                file.name;
              failures.push(
                `${label}: ${err instanceof Error ? err.message : "Upload failed"}`,
              );
            }
            completed++;
            setProgress({ done: completed, total: toUpload.length });
          }
        }),
      );

      setUploading(false);
      setProgress(null);

      if (newDocs.length > 0) {
        setSessionUploadedDocs((prev) => mergeUploadedDocuments(newDocs, prev));
      }

      if (succeeded > 0) {
        onUploaded?.();
        toast.success(
          succeeded === 1
            ? "Document sent to your legal team"
            : `${succeeded} documents sent to your legal team`,
        );
      }
      if (failures.length > 0) {
        toast.error(
          failures.length === 1
            ? failures[0]
            : `${failures.length} files could not be uploaded`,
        );
      }
    },
    [token, onUploaded],
  );

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (uploading) return;
    const files = await collectFilesFromDataTransfer(e.dataTransfer);
    await uploadFiles(files);
  };

  const borderClass =
    variant === "complete"
      ? "border-emerald-900/20 bg-white/80"
      : "border-navy-950/15 bg-white";

  return (
    <div className={cn("space-y-3", className)}>
      <div>
        <p className="text-sm font-semibold text-navy-950">Upload documents</p>
        <p className="mt-1 text-sm text-ink-600">
          PDFs, photos, contracts, and other files go straight to your matter.
          Each file can be up to {formatEvidenceUploadLimit()}.
        </p>
      </div>

      <div
        className={cn(
          "relative rounded-xl border-2 border-dashed p-4 transition-colors sm:p-5",
          dragActive ? "border-navy-800 bg-navy-950/5" : borderClass,
          uploading && "pointer-events-none opacity-70",
        )}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setDragActive(false);
        }}
        onDrop={onDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="sr-only"
          onChange={(e) => {
            const list = e.target.files;
            if (list?.length) void uploadFiles(Array.from(list));
            e.target.value = "";
          }}
        />

        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-950/8">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin text-navy-900" />
            ) : (
              <Upload className="h-5 w-5 text-navy-900" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-navy-950">
              Drop files here or choose from your device
            </p>
            {progress && (
              <p className="text-xs text-ink-600">
                Uploading {progress.done} of {progress.total}…
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full shrink-0 sm:w-auto"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Choose files
          </Button>
        </div>
      </div>

      {uploadedDocs.length > 0 && (
        <div className="rounded-xl border border-emerald-900/12 bg-white/75 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-emerald-950">
            Uploaded to this matter ({uploadedDocs.length})
          </p>
          <ul className="mt-1.5 space-y-1 text-xs text-ink-700">
            {uploadedDocs.slice(0, 12).map((doc) => (
              <li key={doc.id} className="flex items-center gap-1.5 truncate">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden />
                <span className="truncate font-medium text-ink-800">{doc.title}</span>
              </li>
            ))}
            {uploadedDocs.length > 12 && (
              <li className="text-[11px] text-ink-500">
                + {uploadedDocs.length - 12} more uploaded
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}