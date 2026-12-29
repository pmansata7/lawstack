import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { FACTS_PRIMARY_FETCH_LIMIT } from "@/lib/cases/facts-list-limits";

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

  const relationWhere = { caseId: id };

  const [facts, evidence, factTotal, evidenceTotal] = await Promise.all([
    prisma.fact.findMany({
      where: relationWhere,
      orderBy: { createdAt: "desc" },
      take: FACTS_PRIMARY_FETCH_LIMIT,
      select: {
        id: true,
        statement: true,
        date: true,
        category: true,
        source: true,
      },
    }),
    prisma.evidence.findMany({
      where: relationWhere,
      orderBy: { createdAt: "desc" },
      take: FACTS_PRIMARY_FETCH_LIMIT,
      select: {
        id: true,
        title: true,
        type: true,
        fileName: true,
        fileUrl: true,
      },
    }),
    prisma.fact.count({ where: relationWhere }),
    prisma.evidence.count({ where: relationWhere }),
  ]);

  return NextResponse.json({
    facts,
    evidence,
    totals: { facts: factTotal, evidence: evidenceTotal },
    truncated: {
      facts: facts.length < factTotal,
      evidence: evidence.length < evidenceTotal,
    },
  });
}