import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { persistCaseEvidenceFile } from "@/lib/evidence/persist-case-evidence-file";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const formData = await req.formData();
  const file = formData.get("file") as File;
  const titleRaw = formData.get("title");
  const type = formData.get("type") as string;
  const relativePathRaw = formData.get("relativePath");

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "A valid file is required" }, { status: 400 });
  }

  const title =
    typeof titleRaw === "string" && titleRaw.trim().length > 0
      ? titleRaw.trim()
      : file.name;
  const relativePath =
    typeof relativePathRaw === "string" && relativePathRaw.trim().length > 0
      ? relativePathRaw.trim()
      : null;

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    select: { id: true, organizationId: true },
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createSupabaseServerClient();
  const result = await persistCaseEvidenceFile({
    organizationId: caseData.organizationId,
    caseId: id,
    file,
    title,
    type: type ?? "DOCUMENT",
    relativePath,
    supabase,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ evidence: result.evidence });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const evidenceId = new URL(req.url).searchParams.get("id");

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const evidence = await prisma.evidence.findUnique({
    where: { id: evidenceId! },
  });

  if (evidence?.fileUrl) {
    const supabase = await createSupabaseServerClient();
    await supabase.storage.from("evidence").remove([evidence.fileUrl]);
  }

  await prisma.evidence.delete({ where: { id: evidenceId! } });
  return NextResponse.json({ success: true });
}
