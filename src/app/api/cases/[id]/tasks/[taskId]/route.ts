import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { sendTaskAssignedEmail } from "@/lib/email/senders";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, taskId } = await params;
  const body = await req.json();

  const existing = await prisma.caseTask.findFirst({
    where: { id: taskId, case: caseByIdWhere(session, id) },
    include: { case: { select: { title: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const nextAssignee =
    body.assigneeEmail === undefined
      ? existing.assigneeEmail
      : typeof body.assigneeEmail === "string" && body.assigneeEmail.trim()
        ? body.assigneeEmail.trim()
        : null;

  const task = await prisma.caseTask.update({
    where: { id: taskId },
    data: {
      title: body.title ?? existing.title,
      description: body.description ?? existing.description,
      assigneeEmail: nextAssignee,
      claimElement: body.claimElement ?? existing.claimElement,
      status: body.status ?? existing.status,
      dueDate:
        body.dueDate === null
          ? null
          : body.dueDate
            ? new Date(body.dueDate)
            : existing.dueDate,
    },
  });

  if (
    nextAssignee &&
    nextAssignee.includes("@") &&
    nextAssignee.toLowerCase() !== (existing.assigneeEmail ?? "").toLowerCase() &&
    nextAssignee.toLowerCase() !== session.email.toLowerCase()
  ) {
    try {
      await sendTaskAssignedEmail({
        to: nextAssignee,
        caseId: id,
        caseTitle: existing.case.title,
        taskTitle: task.title,
        taskDescription: task.description,
        claimElement: task.claimElement,
        dueDate: task.dueDate,
        assignedByEmail: session.email,
        firmName: session.orgName,
        siteUrl: req.nextUrl.origin,
      });
    } catch (emailError) {
      console.error("[email] Task reassignment email failed:", emailError);
    }
  }

  return NextResponse.json({ task });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, taskId } = await params;

  const existing = await prisma.caseTask.findFirst({
    where: { id: taskId, case: caseByIdWhere(session, id) },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.caseTask.delete({ where: { id: taskId } });
  return NextResponse.json({ ok: true });
}
