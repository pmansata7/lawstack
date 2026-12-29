import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { getUserGranolaApiKey } from "@/lib/integrations/granola-user-key";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseTranscriptImportFile } from "@/lib/transcripts/parse-import";
import { granolaNoteToParsedImport } from "@/lib/transcripts/granola-import";

export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: caseId } = await params;
  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, caseId),
    select: { id: true },
  });
  if (!caseData) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const contentType = req.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const mode = String(formData.get("mode") ?? "import");

    if (mode === "recording") {
      const audio = formData.get("audio");
      const titleRaw = formData.get("title");
      const autoTranscribe = formData.get("autoTranscribe") !== "false";

      if (!audio || typeof audio === "string") {
        return NextResponse.json({ error: "Audio file required" }, { status: 400 });
      }

      const title =
        typeof titleRaw === "string" && titleRaw.trim().length > 0
          ? titleRaw.trim()
          : `Recording ${new Date().toLocaleString()}`;

      const filePath = `${session.orgId}/${caseId}/recordings/${Date.now()}-${audio.name || "recording.webm"}`;
      const [supabase, audioArrayBuffer] = await Promise.all([
        createSupabaseServerClient(),
        audio.arrayBuffer(),
      ]);
      const buffer = Buffer.from(audioArrayBuffer);

      const uploadPromise = supabase.storage
        .from("evidence")
        .upload(filePath, buffer, {
          contentType: audio.type || "audio/webm",
          upsert: false,
        });

      const transcribePromise = autoTranscribe
        ? import("@/lib/transcripts/transcribe-audio").then(
            async ({
              transcribeAudioBuffer,
              TranscriptionNotConfiguredError,
            }) => {
              try {
                const transcribed = await transcribeAudioBuffer(
                  session.orgId,
                  buffer,
                  audio.name || "recording.webm",
                  audio.type,
                );
                return {
                  content: transcribed.content,
                  segments: transcribed.segments as Prisma.InputJsonValue,
                  status: "READY" as const,
                };
              } catch (err) {
                if (err instanceof TranscriptionNotConfiguredError) {
                  return {
                    content: "",
                    segments: undefined,
                    status: "PENDING_TRANSCRIPTION" as const,
                  };
                }
                console.error("Recording transcription failed:", err);
                return {
                  content: "",
                  segments: undefined,
                  status: "FAILED" as const,
                };
              }
            },
          )
        : Promise.resolve({
            content: "",
            segments: undefined,
            status: "PENDING_TRANSCRIPTION" as const,
          });

      const [{ data: uploadData, error: uploadError }, transcription] =
        await Promise.all([uploadPromise, transcribePromise]);

      if (uploadError) {
        console.error("Recording upload error:", uploadError);
      }

      const evidence = await prisma.evidence.create({
        data: {
          caseId,
          type: "AUDIO",
          title,
          fileUrl: uploadData?.path ?? filePath,
          fileName: audio.name || "recording.webm",
          fileSize: buffer.length,
          mimeType: audio.type || "audio/webm",
        },
        select: { id: true },
      });

      const transcript = await prisma.caseTranscript.create({
        data: {
          caseId,
          title,
          source: "RECORDING",
          content: transcription.content,
          segments: transcription.segments,
          recordedAt: new Date(),
          audioEvidenceId: evidence.id,
          status: transcription.status,
        },
      });

      return NextResponse.json({ transcript, evidenceId: evidence.id });
    }

    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "File required" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = parseTranscriptImportFile(
      buffer,
      file.name,
      file.type,
    );

    const transcript = await prisma.caseTranscript.create({
      data: {
        caseId,
        title: parsed.title,
        source: parsed.sourceHint === "granola" ? "GRANOLA" : "IMPORT",
        externalId: parsed.externalId ?? null,
        content: parsed.content,
        segments: parsed.segments ?? undefined,
        summary: parsed.summary ?? null,
        recordedAt: parsed.recordedAt ?? null,
        status: "READY",
        metadata: { fileName: file.name },
      },
    });

    return NextResponse.json({ transcript });
  }

  const body = await req.json().catch(() => ({}));
  const granolaNoteId =
    typeof body.granolaNoteId === "string" ? body.granolaNoteId.trim() : "";

  if (granolaNoteId) {
    const granolaKey = await getUserGranolaApiKey(session.id);
    if (!granolaKey) {
      return NextResponse.json(
        {
          error:
            "Connect your personal Granola API key in Settings → Integrations to import notes, or upload a Granola JSON export file instead.",
        },
        { status: 400 },
      );
    }

    const existing = await prisma.caseTranscript.findFirst({
      where: { caseId, externalId: granolaNoteId, source: "GRANOLA" },
    });
    if (existing) {
      return NextResponse.json({ transcript: existing, duplicate: true });
    }

    try {
      const parsed = await granolaNoteToParsedImport(granolaKey, granolaNoteId);
      const transcript = await prisma.caseTranscript.create({
        data: {
          caseId,
          title: parsed.title,
          source: "GRANOLA",
          externalId: granolaNoteId,
          content: parsed.content,
          segments: parsed.segments ?? undefined,
          summary: parsed.summary ?? null,
          recordedAt: parsed.recordedAt ?? null,
          status: "READY",
        },
      });
      return NextResponse.json({ transcript });
    } catch (err) {
      console.error("Granola import error:", err);
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to import Granola note",
        },
        { status: 502 },
      );
    }
  }

  const manualTitle =
    typeof body.title === "string" ? body.title.trim() : "";
  const manualContent =
    typeof body.content === "string" ? body.content.trim() : "";
  if (manualTitle && manualContent.length >= 20) {
    const transcript = await prisma.caseTranscript.create({
      data: {
        caseId,
        title: manualTitle,
        source: "MANUAL",
        content: manualContent,
        status: "READY",
      },
    });
    return NextResponse.json({ transcript });
  }

  return NextResponse.json(
    { error: "Provide a file, granolaNoteId, or title + content" },
    { status: 400 },
  );
}
