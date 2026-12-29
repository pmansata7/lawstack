import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { caseByIdWhere } from "@/lib/cases/case-access";
import {
  AiNotConfiguredError,
  getAiProviderForOrganization,
} from "@/lib/ai/org-provider";
import {
  buildAnalysisSystemPrompt,
  buildAnalysisUserPrompt,
  buildCaseContext,
} from "@/lib/ai/prompts";
import { CLAIM_TEMPLATES } from "@/lib/legal/claim-templates";
import {
  getProceduralRulePack,
  mergeProceduralChecklist,
} from "@/lib/legal/procedural-rule-packs";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";

export const maxDuration = 60;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const [caseData, providerResult] = await Promise.all([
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
    getAiProviderForOrganization(session.orgId, null, "analysis").then(
      (provider) => ({ ok: true as const, provider }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);

  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!providerResult.ok) {
    if (providerResult.error instanceof AiNotConfiguredError) {
      return NextResponse.json(
        { error: providerResult.error.message },
        { status: 400 },
      );
    }
    throw providerResult.error;
  }
  const provider = providerResult.provider;

  // Build context for AI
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

  try {
    const result = await provider.generateCompletion(
      [
        { role: "system", content: buildAnalysisSystemPrompt() },
        { role: "user", content: buildAnalysisUserPrompt(ctx) },
      ],
      { temperature: 0.3, maxTokens: 4096 },
    );

    // Parse JSON from response (handle markdown code fences)
    let jsonStr = result.content.trim();
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const analysis = JSON.parse(jsonStr);
    const pack = getProceduralRulePack(caseData.jurisdiction);
    const proceduralChecklist = mergeProceduralChecklist(
      analysis.proceduralChecklist ?? [],
      pack,
    );

    const elementMapping = (analysis.elementMapping ?? []) as Array<{
      element?: string;
      gaps?: string[];
    }>;
    const gapTasks = elementMapping
      .filter((row) => Boolean(row.gaps?.length))
      .map((row) => ({
        caseId: id,
        title: `Element gap: ${row.element ?? "claim element"}`,
        description: row.gaps!.join("; "),
        claimElement: row.element ?? null,
        createdByEmail: session.email,
      }));

    // Save analysis, gap tasks, and case status update atomically
    const saved = await prisma.$transaction(async (tx) => {
      const created = await tx.legalAnalysis.create({
        data: {
          caseId: id,
          elementMapping: analysis.elementMapping ?? [],
          strengths: analysis.strengths ?? [],
          vulnerabilities: analysis.vulnerabilities ?? [],
          dismissalRisk: analysis.dismissalRisk ?? "medium",
          riskReasoning: analysis.riskReasoning ?? "",
          citedCases: analysis.citedCases ?? [],
          proceduralChecklist,
          claimStrength: analysis.claimStrength ?? "moderate",
        },
      });
      if (gapTasks.length > 0) {
        await tx.caseTask.createMany({ data: gapTasks });
      }
      await tx.case.update({
        where: { id },
        data: { status: "ANALYSIS" },
      });
      return created;
    });

    const logRun = () =>
      logAnalyticsEvent(session.orgId, session.id, "analysis.run", {
        caseId: id,
        dismissalRisk: saved.dismissalRisk,
      });
    try {
      after(logRun);
    } catch {
      void logRun();
    }

    return NextResponse.json({ analysis: saved });
  } catch (error) {
    console.error("Analysis error:", error);
    return NextResponse.json(
      { error: "Failed to generate analysis. Check AI provider settings." },
      { status: 500 },
    );
  }
}
