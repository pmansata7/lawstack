import { after, NextRequest, NextResponse } from "next/server";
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

  const draft = await prisma.draft.findFirst({
    where: { id: draftId, case: caseByIdWhere(session, id) },
    select: {
      id: true,
      title: true,
      case: { select: { id: true, title: true } },
    },
  });
  if (!draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

  const trimmedContent = content.trim();
  const comment = await prisma.comment.create({
    data: {
      draftId,
      userId: session.id,
      email: session.email,
      section: section ?? null,
      content: trimmedContent,
    },
  });

  const mentionEmails = extractMentionEmails(trimmedContent);
  if (mentionEmails.length > 0) {
    const siteUrl = req.nextUrl.origin;
    const sendMentions = async () => {
      try {
        const orgMembers = await prisma.orgMember.findMany({
          where: { organizationId: session.orgId },
          select: { email: true },
        });
        const memberEmailSet = new Set(
          orgMembers.map((m) => m.email.trim().toLowerCase()),
        );
        const authorLower = session.email.trim().toLowerCase();
        const excerpt =
          trimmedContent.length > 280
            ? `${trimmedContent.slice(0, 277)}…`
            : trimmedContent;

        const targets = mentionEmails.filter(
          (email) => email !== authorLower && memberEmailSet.has(email),
        );
        if (targets.length === 0) return;

        const results = await Promise.allSettled(
          targets.map((email) =>
            sendDraftCommentMentionEmail({
              to: email,
              caseId: draft.case.id,
              caseTitle: draft.case.title,
              draftTitle: draft.title,
              sectionLabel: section ?? null,
              commentExcerpt: excerpt,
              authorEmail: session.email,
              firmName: session.orgName,
              siteUrl,
            }),
          ),
        );
        for (const r of results) {
          if (r.status === "rejected") {
            console.error("[email] Draft mention notification failed:", r.reason);
          }
        }
      } catch (emailError) {
        console.error("[email] Draft mention notification failed:", emailError);
      }
    };
    try {
      after(sendMentions);
    } catch {
      void sendMentions();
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

  const { id, draftId } = await params;
  const commentId = new URL(req.url).searchParams.get("id");
  if (!commentId) {
    return NextResponse.json({ error: "Comment id is required" }, { status: 400 });
  }

  const comment = await prisma.comment.findFirst({
    where: {
      id: commentId,
      draft: { id: draftId, case: caseByIdWhere(session, id) },
    },
    select: { id: true, resolved: true },
  });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  await prisma.comment.update({
    where: { id: comment.id },
    data: { resolved: !comment.resolved },
  });

  return NextResponse.json({ success: true });
}