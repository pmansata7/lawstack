import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";

const MAX_TRANSCRIPTS_LIST = 100;

type TranscriptPreviewRow = {
  id: string;
  title: string;
  source: string;
  status: string;
  summary: string | null;
  recordedAt: Date | null;
  externalId: string | null;
  createdAt: Date;
  preview: string;
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const matter = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    select: { id: true },
  });
  if (!matter) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const transcripts = await prisma.$queryRaw<TranscriptPreviewRow[]>`
    SELECT
      id,
      title,
      source::text AS source,
      status::text AS status,
      summary,
      recorded_at AS "recordedAt",
      external_id AS "externalId",
      created_at AS "createdAt",
      LEFT(content, 280) AS preview
    FROM case_transcripts
    WHERE case_id = ${id}
    ORDER BY recorded_at DESC NULLS LAST, created_at DESC
    LIMIT ${MAX_TRANSCRIPTS_LIST}
  `;

  return NextResponse.json({ transcripts });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const transcriptId = new URL(req.url).searchParams.get("transcriptId");
  if (!transcriptId) {
    return NextResponse.json({ error: "transcriptId required" }, { status: 400 });
  }

  const matter = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    select: { id: true },
  });
  if (!matter) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.caseTranscript.deleteMany({
    where: { id: transcriptId, caseId: id },
  });

  return NextResponse.json({ success: true });
}
