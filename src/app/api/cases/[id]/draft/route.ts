import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import {
  buildDraftingSystemPrompt,
  buildDraftingUserPrompt,
  buildCaseContext,
} from "@/lib/ai/prompts";
import {
  buildAnswerSystemPrompt,
  buildAnswerUserPrompt,
  buildMotionSystemPrompt,
  buildMotionUserPrompt,
  draftTypeFromRequest,
  type MotionKind,
} from "@/lib/ai/draft-document-prompts";
import { CLAIM_TEMPLATES } from "@/lib/legal/claim-templates";
import { parseAiJson, resolveOrgAiProvider } from "@/lib/drafting/resolve-ai-provider";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type { DraftType } from "@prisma/client";

export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { draftType, motionKind } = draftTypeFromRequest(
    body.type as string | undefined,
    body.motionKind as string | undefined,
  );

  try {
    const [caseData, firmTemplates, existingDrafts, provider] = await Promise.all([
      prisma.case.findFirst({
        where: caseByIdWhere(session, id),
        select: {
          id: true,
          title: true,
          courtType: true,
          jurisdiction: true,
          plaintiff: true,
          defendant: true,
          claims: { select: { claimType: true, elements: true } },
          facts: { select: { statement: true, date: true, category: true } },
          evidence: { select: { title: true, type: true } },
          timeline: {
            orderBy: { date: "asc" },
            select: { date: true, title: true, description: true },
          },
          witnesses: { select: { name: true, statement: true } },
          damages: { select: { category: true, amount: true, description: true } },
        },
      }),
      prisma.firmTemplate.findMany({
        where: {
          organizationId: session.orgId,
          draftType: draftType as DraftType,
        },
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
        select: { jurisdiction: true, boilerplate: true, sections: true },
      }),
      prisma.draft.count({ where: { case: caseByIdWhere(session, id) } }),
      resolveOrgAiProvider(session.orgId),
    ]);

    if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const firmTemplate = firmTemplates.find(
      (t) => t.jurisdiction === caseData.jurisdiction || t.jurisdiction === null,
    );

    const ctx = buildCaseContext(
      {
        title: caseData.title,
        courtType: caseData.courtType,
        jurisdiction: caseData.jurisdiction,
        plaintiff: caseData.plaintiff,
        defendant: caseData.defendant,
      },
      caseData.claims,
      CLAIM_TEMPLATES,
      caseData.facts,
      caseData.timeline,
      caseData.witnesses,
      caseData.damages,
      caseData.evidence,
    );

    let systemPrompt = buildDraftingSystemPrompt();
    let userPrompt = buildDraftingUserPrompt(ctx);
    if (draftType === "ANSWER") {
      systemPrompt = buildAnswerSystemPrompt();
      userPrompt = buildAnswerUserPrompt(ctx);
    } else if (draftType === "MOTION") {
      const kind = (motionKind ?? "MTD_RESPONSE") as MotionKind;
      systemPrompt = buildMotionSystemPrompt(kind);
      userPrompt = buildMotionUserPrompt(ctx, kind);
    } else if (draftType === "AMENDMENT") {
      systemPrompt = buildMotionSystemPrompt("AMENDED_COMPLAINT");
      userPrompt = buildMotionUserPrompt(ctx, "AMENDED_COMPLAINT");
    }

    if (firmTemplate?.boilerplate) {
      userPrompt += `\n\nFirm template boilerplate (incorporate where appropriate):\n${firmTemplate.boilerplate}`;
    }
    if (firmTemplate?.sections) {
      userPrompt += `\n\nPreferred section structure:\n${JSON.stringify(firmTemplate.sections)}`;
    }

    const result = await provider.generateCompletion(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { temperature: 0.4, maxTokens: 8192 },
    );

    const draft = parseAiJson(result.content) as {
      title?: string;
      sections?: Array<{ heading: string; body: string }>;
      citations?: unknown;
    };

    const fullContent =
      draft.sections
        ?.map((s) => `${s.heading}\n\n${s.body}`)
        .join("\n\n---\n\n") ?? "";

    const saved = await prisma.$transaction(async (tx) => {
      const draftRow = await tx.draft.create({
        data: {
          caseId: id,
          type: draftType as DraftType,
          motionKind: draftType === "MOTION" ? motionKind ?? "MTD_RESPONSE" : null,
          title:
            draft.title ??
            `${draftType} — ${caseData.title}`,
          content: fullContent,
          sections: draft.sections ?? [],
          citations: draft.citations ?? [],
          version: existingDrafts + 1,
          status: "DRAFT",
        },
      });
      await tx.case.update({
        where: { id },
        data: { status: "DRAFTING" },
      });
      return draftRow;
    });

    const logRun = () =>
      logAnalyticsEvent(session.orgId, session.id, "draft.generated", {
        caseId: id,
        draftType,
        motionKind,
      });
    try {
      after(logRun);
    } catch {
      void logRun();
    }

    return NextResponse.json({ draft: saved });
  } catch (error) {
    console.error("Draft generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate draft. Check AI provider settings." },
      { status: 500 },
    );
  }
}
