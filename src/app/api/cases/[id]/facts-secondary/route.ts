import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { FACTS_SECONDARY_LIST_LIMIT } from "@/lib/cases/facts-list-limits";
import { chronologicalTimelineWindow } from "@/lib/cases/facts-timeline-window";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const caseWhere = caseByIdWhere(session, id);

  const matter = await prisma.case.findFirst({
    where: caseWhere,
    select: { id: true },
  });
  if (!matter) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [timelineRaw, witnesses, damages] = await Promise.all([
    prisma.timelineEntry.findMany({
      where: { case: caseWhere },
      orderBy: { date: "desc" },
      take: FACTS_SECONDARY_LIST_LIMIT,
    }),
    prisma.witness.findMany({
      where: { case: caseWhere },
      orderBy: { createdAt: "desc" },
      take: FACTS_SECONDARY_LIST_LIMIT,
    }),
    prisma.damages.findMany({
      where: { case: caseWhere },
      orderBy: { createdAt: "desc" },
      take: FACTS_SECONDARY_LIST_LIMIT,
    }),
  ]);

  const timeline = chronologicalTimelineWindow(timelineRaw);

  return NextResponse.json({
    timeline,
    witnesses,
    damages,
    truncated: {
      timeline: timelineRaw.length === FACTS_SECONDARY_LIST_LIMIT,
      witnesses: witnesses.length === FACTS_SECONDARY_LIST_LIMIT,
      damages: damages.length === FACTS_SECONDARY_LIST_LIMIT,
    },
  });
}