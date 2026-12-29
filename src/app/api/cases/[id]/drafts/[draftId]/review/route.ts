import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import {
  buildDraftReviewSystemPrompt,
  buildDraftReviewUserPrompt,
} from "@/lib/ai/draft-review-prompts";
import { parseAiJson, resolveOrgAiProvider } from "@/lib/drafting/resolve-ai-provider";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type { Prisma } from "@prisma/client";

export const maxDuration = 60;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; draftId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, draftId } = await params;

  try {
    const [draft, latestAnalysis, provider] = await Promise.all([
      prisma.draft.findFirst({
        where: { id: draftId, case: caseByIdWhere(session, id) },
        select: {
          id: true,
          type: true,
          sections: true,
          case: { select: { title: true, jurisdiction: true } },
        },
      }),
      prisma.legalAnalysis.findFirst({
        where: { case: caseByIdWhere(session, id) },
        orderBy: { createdAt: "desc" },
        select: { elementMapping: true },
      }),
      resolveOrgAiProvider(session.orgId),
    ]);

    if (!draft) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const sections = (draft.sections as Array<{ heading: string; body: string }>) ?? [];

    const result = await provider.generateCompletion(
      [
        { role: "system", content: buildDraftReviewSystemPrompt() },
        {
          role: "user",
          content: buildDraftReviewUserPrompt({
            caseTitle: draft.case?.title ?? "Matter",
            jurisdiction: draft.case?.jurisdiction ?? "",
            draftType: draft.type,
            sections,
            elementMapping: latestAnalysis?.elementMapping,
          }),
        },
      ],
      { temperature: 0.2, maxTokens: 4096 },
    );

    const report = parseAiJson(result.content);

    const updated = await prisma.draft.update({
      where: { id: draftId },
      data: {
        reviewReport: report as Prisma.InputJsonValue,
        status: "IN_REVIEW",
      },
    });

    const logRun = () =>
      logAnalyticsEvent(session.orgId, session.id, "draft.review_run", {
        caseId: id,
        draftId,
        score: (report as { overallScore?: number }).overallScore,
      });
    try {
      after(logRun);
    } catch {
      void logRun();
    }

    return NextResponse.json({ draft: updated, report });
  } catch (error) {
    console.error("Draft review error:", error);
    return NextResponse.json({ error: "Review agent failed" }, { status: 500 });
  }
}
