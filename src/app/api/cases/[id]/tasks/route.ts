import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { sendTaskAssignedEmail } from "@/lib/email/senders";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const tasks = await prisma.caseTask.findMany({
    where: { case: caseByIdWhere(session, id) },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ tasks });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();

  const matter = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    select: { id: true, title: true },
  });
  if (!matter) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const assigneeEmail =
    typeof body.assigneeEmail === "string" && body.assigneeEmail.trim()
      ? body.assigneeEmail.trim()
      : null;

  const task = await prisma.caseTask.create({
    data: {
      caseId: id,
      title: body.title,
      description: body.description ?? null,
      assigneeEmail,
      claimElement: body.claimElement ?? null,
      status: body.status ?? "OPEN",
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      createdByEmail: session.email,
    },
  });

  if (
    assigneeEmail &&
    assigneeEmail.includes("@") &&
    assigneeEmail.toLowerCase() !== session.email.toLowerCase()
  ) {
    const siteUrl = req.nextUrl.origin;
    const sendMail = async () => {
      try {
        await sendTaskAssignedEmail({
          to: assigneeEmail,
          caseId: matter.id,
          caseTitle: matter.title,
          taskTitle: task.title,
          taskDescription: task.description,
          claimElement: task.claimElement,
          dueDate: task.dueDate,
          assignedByEmail: session.email,
          firmName: session.orgName,
          siteUrl,
        });
      } catch (emailError) {
        console.error("[email] Task assignment email failed:", emailError);
      }
    };
    try {
      after(sendMail);
    } catch {
      void sendMail();
    }
  }

  return NextResponse.json({ task });
}
