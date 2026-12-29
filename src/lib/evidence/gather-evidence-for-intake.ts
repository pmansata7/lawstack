import "server-only";

import { after } from "next/server";
import type { Evidence, Prisma } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { extractTextFromBuffer } from "@/lib/evidence/extract-text-from-buffer";
import { resolveEvidenceStoragePath } from "@/lib/evidence/resolve-storage-path";
import { prisma } from "@/lib/prisma";
import type { IAiProvider } from "@/lib/ai/provider";

export type EvidenceIntakeBlock = {
  id: string;
  title: string;
  fileName: string;
  type: string;
  text: string;
};

const PER_FILE_CHAR_LIMIT = 10_000;
const TOTAL_CHAR_LIMIT = 90_000;
const CONDENSE_THRESHOLD = 85_000;
const EXTRACTION_CONCURRENCY = 4;

async function downloadEvidenceBuffer(
  supabase: SupabaseClient,
  fileUrl: string,
): Promise<Buffer | null> {
  try {
    const path = resolveEvidenceStoragePath(fileUrl);
    const { data, error } = await supabase.storage
      .from("evidence")
      .download(path);
    if (error || !data) {
      console.warn("Evidence download failed:", path, error?.message);
      return null;
    }
    return Buffer.from(await data.arrayBuffer());
  } catch (err) {
    console.warn("Evidence download error:", err);
    return null;
  }
}

function metadataObject(evidence: Evidence): Record<string, unknown> | null {
  const meta = evidence.metadata;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return null;
  }
  return meta as Record<string, unknown>;
}

function metadataRelativePath(evidence: Evidence): string | null {
  const meta = metadataObject(evidence);
  const relativePath = meta?.relativePath;
  return typeof relativePath === "string" && relativePath.length > 0
    ? relativePath
    : null;
}

function metadataCachedExtractedText(evidence: Evidence): string | null {
  const meta = metadataObject(evidence);
  return typeof meta?.extractedText === "string" && meta.extractedText.length > 0
    ? meta.extractedText
    : null;
}

function scheduleMetadataCacheWrites(
  updates: Array<{ id: string; metadata: Prisma.InputJsonValue }>,
) {
  if (updates.length === 0) return;
  const run = async () => {
    await Promise.allSettled(
      updates.map((u) =>
        prisma.evidence.update({
          where: { id: u.id },
          data: { metadata: u.metadata },
        }),
      ),
    );
  };
  try {
    after(run);
  } catch {
    void run();
  }
}

export async function extractEvidenceIntakeBlocks(
  evidenceList: Evidence[],
): Promise<EvidenceIntakeBlock[]> {
  if (evidenceList.length === 0) return [];

  const blocks = new Array<EvidenceIntakeBlock>(evidenceList.length);
  const uncachedIndices: number[] = [];

  for (let i = 0; i < evidenceList.length; i++) {
    const item = evidenceList[i];
    const displayPath =
      metadataRelativePath(item) ?? item.fileName ?? item.title;
    const cachedText = metadataCachedExtractedText(item);

    if (cachedText !== null || !item.fileUrl) {
      blocks[i] = {
        id: item.id,
        title: item.title,
        fileName: displayPath,
        type: item.type,
        text: cachedText ?? "",
      };
    } else {
      uncachedIndices.push(i);
    }
  }

  if (uncachedIndices.length === 0) {
    return blocks;
  }

  const supabase = isSupabaseConfigured()
    ? await createSupabaseServerClient()
    : null;

  const pendingCacheWrites: Array<{
    id: string;
    metadata: Prisma.InputJsonValue;
  }> = [];

  let cursor = 0;
  const workerCount = Math.min(EXTRACTION_CONCURRENCY, uncachedIndices.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < uncachedIndices.length) {
        const index = uncachedIndices[cursor++];
        const item = evidenceList[index];
        const displayPath =
          metadataRelativePath(item) ?? item.fileName ?? item.title;
        let text = "";

        if (supabase && item.fileUrl) {
          const buffer = await downloadEvidenceBuffer(supabase, item.fileUrl);
          if (buffer) {
            text = await extractTextFromBuffer(
              buffer,
              item.mimeType,
              displayPath,
              PER_FILE_CHAR_LIMIT,
            );
            if (text.length > 0) {
              const existingMeta = metadataObject(item) ?? {};
              pendingCacheWrites.push({
                id: item.id,
                metadata: {
                  ...existingMeta,
                  extractedText: text,
                } as Prisma.InputJsonValue,
              });
            }
          }
        }

        blocks[index] = {
          id: item.id,
          title: item.title,
          fileName: displayPath,
          type: item.type,
          text,
        };
      }
    }),
  );

  scheduleMetadataCacheWrites(pendingCacheWrites);

  return blocks;
}

function formatEvidenceBlocks(blocks: EvidenceIntakeBlock[]): string {
  const manifest = blocks
    .map(
      (b, i) =>
        `${i + 1}. [${b.type}] ${b.title}${b.fileName !== b.title ? ` — ${b.fileName}` : ""}`,
    )
    .join("\n");

  const sections = blocks
    .map((b) => {
      const body =
        b.text.length > 0
          ? b.text
          : "(No extractable text — use filename/path and type as context.)";
      return `### Document: ${b.title}\nFile: ${b.fileName}\nType: ${b.type}\n\n${body}`;
    })
    .join("\n\n---\n\n");

  return `Uploaded case documents (${blocks.length} files):\n${manifest}\n\n---\n\n${sections}`;
}

function trimBlocksToCharBudget(
  blocks: EvidenceIntakeBlock[],
  maxChars: number,
): string {
  let used = 0;
  const parts: string[] = [];
  const manifest = blocks
    .map(
      (b, i) =>
        `${i + 1}. [${b.type}] ${b.title}${b.fileName !== b.title ? ` — ${b.fileName}` : ""}`,
    )
    .join("\n");
  parts.push(
    `Uploaded case documents (${blocks.length} files):\n${manifest}\n\n---\n\n`,
  );
  used = parts[0].length;

  for (const b of blocks) {
    const header = `### Document: ${b.title}\nFile: ${b.fileName}\nType: ${b.type}\n\n`;
    const body =
      b.text.length > 0
        ? b.text
        : "(No extractable text — use filename/path and type as context.)";
    const remaining = maxChars - used - header.length - 8;
    if (remaining <= 200) {
      parts.push(
        `\n… [${blocks.length - parts.length + 1} additional documents omitted from full text; use the manifest above.]`,
      );
      break;
    }
    const slice =
      body.length > remaining
        ? `${body.slice(0, remaining)}\n… [truncated]`
        : body;
    parts.push(`${header}${slice}\n\n---\n\n`);
    used += header.length + slice.length + 8;
  }

  return parts.join("");
}

async function condenseWithAi(
  provider: IAiProvider,
  blocks: EvidenceIntakeBlock[],
  rawContext: string,
): Promise<string> {
  const result = await provider.generateCompletion(
    [
      {
        role: "system",
        content:
          "You are a litigation paralegal reviewing case files. Produce a dense factual digest from the provided document excerpts. Preserve exact dates, party names, dollar amounts, locations, and which document each fact came from. Use bullet points grouped by theme (timeline, parties, damages, communications, repairs, etc.). Do not invent facts not supported by the text.",
      },
      {
        role: "user",
        content: `Digest these ${blocks.length} case documents for later fact extraction:\n\n${rawContext.slice(0, 200_000)}`,
      },
    ],
    { temperature: 0.2, maxTokens: 8192 },
  );

  return `AI digest of ${blocks.length} uploaded documents:\n${result.content.trim()}`;
}

export async function buildEvidenceContextForFactsIntake(
  evidenceList: Evidence[],
  provider?: IAiProvider,
): Promise<{ context: string; documentCount: number; withTextCount: number }> {
  if (evidenceList.length === 0) {
    return { context: "", documentCount: 0, withTextCount: 0 };
  }

  const blocks = await extractEvidenceIntakeBlocks(evidenceList);
  const withTextCount = blocks.filter((b) => b.text.length > 0).length;
  const formatted = formatEvidenceBlocks(blocks);

  if (formatted.length <= CONDENSE_THRESHOLD) {
    return {
      context: formatted,
      documentCount: blocks.length,
      withTextCount,
    };
  }

  const trimmed = trimBlocksToCharBudget(blocks, TOTAL_CHAR_LIMIT);
  if (trimmed.length <= CONDENSE_THRESHOLD || !provider) {
    return {
      context: trimmed,
      documentCount: blocks.length,
      withTextCount,
    };
  }

  const digest = await condenseWithAi(provider, blocks, trimmed);
  return {
    context: digest,
    documentCount: blocks.length,
    withTextCount,
  };
}
