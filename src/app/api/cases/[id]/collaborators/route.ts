import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  canManageCaseCollaborators,
  caseByIdWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";

async function loadMatter(session: CaseAccessSession, caseId: string) {
  return prisma.case.findFirst({
    where: caseByIdWhere(session, caseId),
    select: { id: true, title: true },
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const matter = await loadMatter(session, id);
  if (!matter) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [collaborators, members] = await Promise.all([
    prisma.collaboration.findMany({
      where: { caseId: id },
      orderBy: { createdAt: "asc" },
    }),
    prisma.orgMember.findMany({
      where: { organizationId: session.orgId },
      orderBy: { createdAt: "asc" },
      select: {
        userId: true,
        email: true,
        role: true,
      },
    }),
  ]);

  return NextResponse.json({
    matterTitle: matter.title,
    collaborators,
    members,
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => null);

  const userId =
    body && typeof body.userId === "string" ? body.userId.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: "Select a teammate to add." }, { status: 400 });
  }

  const [matter, canManage, member] = await Promise.all([
    loadMatter(session, id),
    canManageCaseCollaborators(session, id),
    prisma.orgMember.findFirst({
      where: { organizationId: session.orgId, userId },
      select: { userId: true, email: true },
    }),
  ]);
  if (!matter) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canManage) {
    return NextResponse.json(
      { error: "You do not have permission to manage matter access." },
      { status: 403 },
    );
  }
  if (!member) {
    return NextResponse.json(
      { error: "That person is not in your organization." },
      { status: 400 },
    );
  }

  const collaborator = await prisma.collaboration.upsert({
    where: {
      caseId_userId: { caseId: id, userId: member.userId },
    },
    create: {
      caseId: id,
      userId: member.userId,
      email: member.email,
      permission: "edit",
    },
    update: {
      email: member.email,
    },
  });

  return NextResponse.json({ collaborator }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const userId = new URL(req.url).searchParams.get("userId")?.trim();
  if (!userId) {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }

  const [matter, canManage] = await Promise.all([
    loadMatter(session, id),
    canManageCaseCollaborators(session, id),
  ]);
  if (!matter) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canManage) {
    return NextResponse.json(
      { error: "You do not have permission to manage matter access." },
      { status: 403 },
    );
  }

  await prisma.collaboration.deleteMany({
    where: { caseId: id, userId },
  });

  return NextResponse.json({ success: true });
}