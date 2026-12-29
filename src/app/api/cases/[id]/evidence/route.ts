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

  const [caseData, supabase] = await Promise.all([
    prisma.case.findFirst({
      where: caseByIdWhere(session, id),
      select: { id: true, organizationId: true },
    }),
    createSupabaseServerClient(),
  ]);
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const result = await persistCaseEvidenceFile({
    organizationId: caseData.organizationId,
    caseId: id,
    file,
    title,
    type: type ?? "DOCUMENT",
    relativePath,
    supabase,
    skipCaseCheck: true,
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
  if (!evidenceId) {
    return NextResponse.json({ error: "Evidence id is required" }, { status: 400 });
  }

  const evidence = await prisma.evidence.findFirst({
    where: { id: evidenceId, case: caseByIdWhere(session, id) },
    select: { id: true, fileUrl: true },
  });
  if (!evidence) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await Promise.all([
    evidence.fileUrl
      ? createSupabaseServerClient().then((supabase) =>
          supabase.storage.from("evidence").remove([evidence.fileUrl!]),
        )
      : Promise.resolve(),
    prisma.evidence.delete({ where: { id: evidence.id } }),
  ]);

  return NextResponse.json({ success: true });
}
