import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { getCaseForSession } from "@/lib/cases/get-case-for-org";
import { caseByIdWhere } from "@/lib/cases/case-access";
import { prisma } from "@/lib/prisma";
import {
  buildFactsIntakeSystemPrompt,
  buildFactsIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
import { normalizeFactsIntake } from "@/lib/ai/intake-schemas";
import { parseCompletionJson } from "@/lib/ai/parse-completion-json";
import {
  AiNotConfiguredError,
  getAiProviderForOrganization,
} from "@/lib/ai/org-provider";
import { buildEvidenceContextForFactsIntake } from "@/lib/evidence/gather-evidence-for-intake";
import { buildTranscriptsContextForIntake } from "@/lib/transcripts/build-transcript-context";
import { applyFactsIntakeSuggestion } from "@/lib/cases/apply-facts-intake";

export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; transcriptId: string }> },
) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: caseId, transcriptId } = await params;
    const body = await req.json().catch(() => ({}));
    const narrative =
      typeof body.narrative === "string" ? body.narrative.trim() : "";
    const includeDocuments = body.includeDocuments !== false;
    const apply = body.apply !== false;

    const caseScope = caseByIdWhere(session, caseId);
    const [caseData, transcript, evidenceList, providerResult] =
      await Promise.all([
        getCaseForSession(session, caseId, {
          claims: { select: { claimType: true } },
        }),
        prisma.caseTranscript.findFirst({
          where: { id: transcriptId, case: caseScope },
        }),
        includeDocuments
          ? prisma.evidence.findMany({
              where: { case: caseScope },
              orderBy: { createdAt: "asc" },
            })
          : Promise.resolve([]),
        getAiProviderForOrganization(session.orgId, null).then(
          (provider) => ({ ok: true as const, provider }),
          (error: unknown) => ({ ok: false as const, error }),
        ),
      ]);

    if (!caseData) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!transcript) {
      return NextResponse.json({ error: "Transcript not found" }, { status: 404 });
    }

    if (transcript.status !== "READY" || transcript.content.trim().length < 20) {
      return NextResponse.json(
        {
          error:
            "Transcript needs transcribed text (20+ characters). Run Transcribe first for recordings.",
        },
        { status: 400 },
      );
    }

    if (!providerResult.ok) {
      throw providerResult.error;
    }
    const provider = providerResult.provider;

    const { context: documentContext, documentCount, withTextCount } =
      await buildEvidenceContextForFactsIntake(evidenceList, provider);

    const transcriptContext = buildTranscriptsContextForIntake([transcript]);
    const combinedContext = [transcriptContext, documentContext]
      .filter(Boolean)
      .join("\n\n---\n\n");

    const result = await provider.generateCompletion(
      [
        { role: "system", content: buildFactsIntakeSystemPrompt() },
        {
          role: "user",
          content: buildFactsIntakeUserPrompt(
            narrative ||
              "Extract litigation facts from the selected meeting/call transcript.",
            {
              title: caseData.title,
              courtType: caseData.courtType,
              jurisdiction: caseData.jurisdiction,
              plaintiff: caseData.plaintiff,
              defendant: caseData.defendant,
              claims: caseData.claims.map((c) => c.claimType),
            },
            combinedContext,
          ),
        },
      ],
      { temperature: 0.25, maxTokens: 8192 },
    );

    const suggestion = normalizeFactsIntake(
      parseCompletionJson<unknown>(result.content),
    );

    if (!apply) {
      return NextResponse.json({
        suggestion,
        transcriptId,
        documents: { total: documentCount, withExtractedText: withTextCount },
      });
    }

    const created = await applyFactsIntakeSuggestion(caseId, suggestion, {
      defaultFactSource: transcript.title,
    });

    return NextResponse.json({
      suggestion,
      applied: created,
      transcriptId,
      documents: { total: documentCount, withExtractedText: withTextCount },
    });
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("Transcript analyze error:", error);
    return NextResponse.json(
      { error: "Failed to analyze transcript. Check AI settings and try again." },
      { status: 500 },
    );
  }
}
