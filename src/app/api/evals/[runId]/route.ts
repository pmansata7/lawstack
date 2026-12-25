import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { isSuperAdminSession } from "@/lib/auth/super-admin";
import { prisma } from "@/lib/prisma";
import { isAdminRole } from "@/lib/evals/scoring";
import { getEvalRunDetailForOrg } from "@/lib/evals/service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ runId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session) && !isAdminRole(session.role)) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 },
    );
  }

  const { runId } = await params;
  const run = await getEvalRunDetailForOrg(session.orgId, runId);
  if (!run) {
    return NextResponse.json({ error: "Eval run not found" }, { status: 404 });
  }

  return NextResponse.json({ run });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ runId: string }> },
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session) && !isAdminRole(session.role)) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 },
    );
  }

  const { runId } = await params;
  const existing = await prisma.evalRun.findFirst({
    where: { id: runId, organizationId: session.orgId },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Eval run not found" }, { status: 404 });
  }

  await prisma.evalRun.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true, id: existing.id });
}
