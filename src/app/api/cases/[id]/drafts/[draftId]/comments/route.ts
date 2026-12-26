import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { extractMentionEmails } from "@/lib/collaboration/mentions";
import { sendDraftCommentMentionEmail } from "@/lib/email/senders";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; draftId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, draftId } = await params;
  const { content, section } = await req.json();

  if (typeof content !== "string" || !content.trim()) {
    return NextResponse.json({ error: "Comment cannot be empty." }, { status: 400 });
  }

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    select: { id: true, title: true },
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const draft = await prisma.draft.findFirst({
    where: { id: draftId, caseId: id },
    select: { id: true, title: true },
  });
  if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

  const comment = await prisma.comment.create({
    data: {
      draftId,
      userId: session.id,
      email: session.email,
      section: section ?? null,
      content: content.trim(),
    },
  });

  const mentionEmails = extractMentionEmails(content);
  if (mentionEmails.length > 0) {
    const orgMembers = await prisma.orgMember.findMany({
      where: { organizationId: session.orgId },
      select: { email: true },
    });
    const memberEmailSet = new Set(
      orgMembers.map((m) => m.email.trim().toLowerCase()),
    );
    const authorLower = session.email.trim().toLowerCase();
    const excerpt =
      content.trim().length > 280
        ? `${content.trim().slice(0, 277)}…`
        : content.trim();

    for (const email of mentionEmails) {
      if (email === authorLower || !memberEmailSet.has(email)) continue;
      try {
        await sendDraftCommentMentionEmail({
          to: email,
          caseId: caseData.id,
          caseTitle: caseData.title,
          draftTitle: draft.title,
          sectionLabel: section ?? null,
          commentExcerpt: excerpt,
          authorEmail: session.email,
          firmName: session.orgName,
          siteUrl: req.nextUrl.origin,
        });
      } catch (emailError) {
        console.error("[email] Draft mention notification failed:", emailError);
      }
    }
  }

  return NextResponse.json({ comment });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; draftId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const commentId = new URL(req.url).searchParams.get("id");

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
  });
  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const comment = await prisma.comment.findUnique({
    where: { id: commentId! },
  });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  await prisma.comment.update({
    where: { id: commentId! },
    data: { resolved: !comment.resolved },
  });

  return NextResponse.json({ success: true });
}