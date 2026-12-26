import { NextRequest, NextResponse } from "next/server";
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

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const caseData = await prisma.case.findFirst({
    where: caseByIdWhere(session, id),
    include: {
      claims: true,
      facts: true,
      evidence: true,
      timeline: { orderBy: { date: "asc" } },
      witnesses: true,
      damages: true,
    },
  });

  if (!caseData) return NextResponse.json({ error: "Not found" }, { status: 404 });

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

  // Get AI provider using platform environment keys (with optional org model routing)
  let provider;
  try {
    provider = await getAiProviderForOrganization(
      session.orgId,
      null,
      "analysis",
    );
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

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

    // Save analysis
    const saved = await prisma.legalAnalysis.create({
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

    await logAnalyticsEvent(session.orgId, session.id, "analysis.run", {
      caseId: id,
      dismissalRisk: saved.dismissalRisk,
    });

    const elementMapping = (analysis.elementMapping ?? []) as Array<{
      element?: string;
      gaps?: string[];
    }>;
    for (const row of elementMapping) {
      if (!row.gaps?.length) continue;
      await prisma.caseTask.create({
        data: {
          caseId: id,
          title: `Element gap: ${row.element ?? "claim element"}`,
          description: row.gaps.join("; "),
          claimElement: row.element ?? null,
          createdByEmail: session.email,
        },
      });
    }

    // Update case status
    await prisma.case.update({
      where: { id },
      data: { status: "ANALYSIS" },
    });

    return NextResponse.json({ analysis: saved });
  } catch (error) {
    console.error("Analysis error:", error);
    return NextResponse.json(
      { error: "Failed to generate analysis. Check AI provider settings." },
      { status: 500 },
    );
  }
}
