import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const entry = await prisma.timelineEntry.create({
    data: {
      caseId: id,
      date: new Date(body.date),
      title: body.title,
      description: body.description ?? null,
    },
  });

  return NextResponse.json({ entry });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const entryId = new URL(req.url).searchParams.get("id");

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.timelineEntry.delete({ where: { id: entryId! } });
  return NextResponse.json({ success: true });
}
