import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runAdaptiveIntakeTurn } from "@/lib/adaptive-intake/service";
import {
  buildCaseIntakeSystemPrompt,
  buildCaseIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
import { catalogFallbackQuestions } from "@/lib/adaptive-intake/fallback-questions";
import { normalizeNextQuestions } from "@/lib/adaptive-intake/normalize-next-questions";
import { coerceFactCategory, normalizeCaseIntake } from "@/lib/ai/intake-schemas";
import {
  buildAdaptiveAnswerMergePrompt,
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "@/lib/ai/adaptive-intake-prompts";
import {
  getDefendantIntakeQuestions,
  getIntakeQuestionsForClaims,
} from "@/lib/legal/intake-requirements";
import { parseAiJson } from "@/lib/drafting/resolve-ai-provider";
import { parseCompletionJson } from "@/lib/ai/parse-completion-json";
import {
  isPlatformClientIntakeAiConfigured,
  resolvePlatformClientIntakeProvider,
} from "@/lib/client-intake/resolve-ai-provider";
import { finalizeClientIntakeLink } from "@/lib/client-intake/complete";
import {
  emptyAccumulatedIntake,
  type AccumulatedClientIntake,
  type ClientIntakePrefill,
  type ClientIntakeQuestion,
  type ClientIntakeSessionMessage,
  type EvidenceNeed,
} from "@/lib/client-intake/types";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";
import {
  getPublicVoiceIntakeConfig,
  twilioIntakeWebhookUrl,
} from "@/lib/client-intake/voice-config";
import { clientIntakeLinkAllowsDocumentUpload } from "@/lib/client-intake/document-upload-policy";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { buildIntakeTranscript } from "@/lib/client-intake/transcript";
import { resolveAssistantMessages } from "@/lib/client-intake/assistant-message";
import { parseAdaptiveTurnJson } from "@/lib/adaptive-intake/parse-adaptive-turn";
import { isRetryableAiCompletionError } from "@/lib/ai/completion-retry";
import type { IAiProvider } from "@/lib/ai/provider";

function mergeAccumulated(
  base: AccumulatedClientIntake,
  patch: Partial<AccumulatedClientIntake>,
): AccumulatedClientIntake {
  return {
    facts: [...base.facts, ...(patch.facts ?? [])],
    timeline: [...base.timeline, ...(patch.timeline ?? [])],
    witnesses: [...base.witnesses, ...(patch.witnesses ?? [])],
    damages: [...base.damages, ...(patch.damages ?? [])],
  };
}

function readAccumulated(link: ClientIntakeLink): AccumulatedClientIntake {
  const raw = link.accumulatedIntake;
  if (!raw || typeof raw !== "object") return emptyAccumulatedIntake();
  return mergeAccumulated(emptyAccumulatedIntake(), raw as AccumulatedClientIntake);
}

export async function runClientIntakeTurn(
  link: ClientIntakeLink,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
) {
  await prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: {
      lastAccessedAt: new Date(),
      status: link.status === "PENDING" ? "IN_PROGRESS" : link.status,
    },
  });

  if (link.caseId) {
    const result = await runAdaptiveIntakeTurn(link.caseId, link.organizationId, input, {
      getProvider: () => resolvePlatformClientIntakeProvider(),
    });
    const evidenceNeeds = (result.evidenceRequests ?? []) as EvidenceNeed[];
    if (result.complete) {
      await finalizeClientIntakeLink(
        { ...link, caseId: link.caseId },
        evidenceNeeds,
      );
    } else {
      await prisma.clientIntakeLink.update({
        where: { id: link.id },
        data: {
          intakePhase: result.complete ? "complete" : "active",
          evidenceNeeds: evidenceNeeds.length ? (evidenceNeeds as object) : undefined,
        },
      });
    }
    const sessionMessages =
      (result.session.messages as ClientIntakeSessionMessage[]) ?? [];
    return {
      complete: result.complete,
      nextQuestions: result.nextQuestions as ClientIntakeQuestion[],
      evidenceRequests: evidenceNeeds,
      needsCaseSetup: false,
      progress: computeProgress(
        result.session.coverage as { answeredQuestionIds?: string[] } | null,
        result.nextQuestions?.length ?? 0,
        Boolean(result.complete),
      ),
      assistantMessage: result.assistantMessage ?? null,
      spokenMessage: result.spokenMessage ?? null,
      transcript: buildIntakeTranscript(sessionMessages),
    };
  }

  return runStandaloneClientIntakeTurn(link, input);
}

export type ClientIntakeTurnTiming = {
  casePrefillMs?: number;
  adaptiveMs?: number;
  parallelFirstTurn?: boolean;
};

function computeProgress(
  coverage: { answeredQuestionIds?: string[] } | null,
  pendingCount: number,
  complete: boolean,
): number {
  if (complete) return 100;
  const answered = coverage?.answeredQuestionIds?.length ?? 0;
  const total = answered + pendingCount + 1;
  return Math.min(92, Math.round((answered / Math.max(total, 1)) * 100));
}

function catalogForPrefill(prefill: ClientIntakePrefill, linkPartyRole: ClientIntakeLink["partyRole"]) {
  const role = prefill.partyRole ?? linkPartyRole;
  const claimTypes = prefill.claimTypes ?? [];
  return role === "DEFENDANT"
    ? getDefendantIntakeQuestions()
    : getIntakeQuestionsForClaims(claimTypes);
}

async function runParallelFirstTurnCompletions(
  provider: IAiProvider,
  linkId: string,
  narrativeTrim: string,
  partyRole: ClientIntakeLink["partyRole"],
  messages: ClientIntakeSessionMessage[],
  interimCatalog: ReturnType<typeof catalogForPrefill>,
  answeredIds: string[],
): Promise<{
  caseContent: string;
  adaptiveContent: string;
  casePrefillMs: number;
  adaptiveMs: number;
  parallelFirstTurn: boolean;
}> {
  const caseMessages = [
    { role: "system" as const, content: buildCaseIntakeSystemPrompt() },
    { role: "user" as const, content: buildCaseIntakeUserPrompt(narrativeTrim) },
  ];
  const adaptiveMessages = [
    {
      role: "system" as const,
      content: buildAdaptiveIntakeSystemPrompt(partyRole),
    },
    {
      role: "user" as const,
      content: buildAdaptiveIntakeUserPrompt({
        caseTitle: "New client intake",
        jurisdiction: "unspecified",
        claimTypes: [],
        narrative: narrativeTrim,
        priorMessages: messages,
        questionCatalog: interimCatalog,
        answeredIds,
      }),
    },
  ];
  const caseOptions = { temperature: 0.2, maxTokens: 1536 };
  const adaptiveOptions = { temperature: 0.25, maxTokens: 2560 };

  const runCase = () => provider.generateCompletion(caseMessages, caseOptions);
  const runAdaptive = () =>
    provider.generateCompletion(adaptiveMessages, adaptiveOptions);

  const caseStarted = Date.now();
  const adaptiveStarted = Date.now();
  try {
    const [caseResult, adaptiveResult] = await Promise.all([runCase(), runAdaptive()]);
    return {
      caseContent: caseResult.content,
      adaptiveContent: adaptiveResult.content,
      casePrefillMs: Date.now() - caseStarted,
      adaptiveMs: Date.now() - adaptiveStarted,
      parallelFirstTurn: true,
    };
  } catch (parallelError) {
    if (!isRetryableAiCompletionError(parallelError)) {
      throw parallelError;
    }
    console.warn("client-intake first turn: parallel AI failed; retrying sequential", {
      linkId,
    });
    const seqCaseStarted = Date.now();
    const caseResult = await runCase();
    const casePrefillMs = Date.now() - seqCaseStarted;
    const seqAdaptiveStarted = Date.now();
    const adaptiveResult = await runAdaptive();
    const adaptiveMs = Date.now() - seqAdaptiveStarted;
    return {
      caseContent: caseResult.content,
      adaptiveContent: adaptiveResult.content,
      casePrefillMs,
      adaptiveMs,
      parallelFirstTurn: false,
    };
  }
}

async function runStandaloneClientIntakeTurn(
  link: ClientIntakeLink,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
) {
  const messages = (link.intakeMessages as ClientIntakeSessionMessage[]) ?? [];
  const coverage = (link.intakeCoverage as { answeredQuestionIds?: string[] }) ?? {
    answeredQuestionIds: [],
  };
  const answeredIds = [...(coverage.answeredQuestionIds ?? [])];
  let prefill = link.prefill as ClientIntakePrefill | null;
  let accumulated = readAccumulated(link);
  let parallelParsed: ReturnType<typeof parseAdaptiveTurnJson> | null = null;
  const intakeTiming: ClientIntakeTurnTiming = {};

  const provider = await resolvePlatformClientIntakeProvider();

  if (input.narrative?.trim()) {
    const narrativeTrim = input.narrative.trim();
    messages.push({ role: "user", content: `Narrative: ${narrativeTrim}` });

    const partyRole = link.partyRole;
    const interimPrefill: ClientIntakePrefill = {
      ...normalizeCaseIntake({
        title: "New client intake",
        jurisdiction: "unspecified",
        claimTypes: [],
      }),
      partyRole,
    };
    const interimCatalog = catalogForPrefill(interimPrefill, partyRole);

    const firstTurn = await runParallelFirstTurnCompletions(
      provider,
      link.id,
      narrativeTrim,
      partyRole,
      messages,
      interimCatalog,
      answeredIds,
    );
    intakeTiming.parallelFirstTurn = firstTurn.parallelFirstTurn;
    intakeTiming.casePrefillMs = firstTurn.casePrefillMs;
    intakeTiming.adaptiveMs = firstTurn.adaptiveMs;

    let suggestion;
    try {
      suggestion = normalizeCaseIntake(
        parseCompletionJson<unknown>(firstTurn.caseContent),
      );
    } catch {
      console.warn("Client intake case prefill: could not parse model JSON");
      suggestion = normalizeCaseIntake({
        title: "New client intake",
        claimTypes: [],
      });
    }
    prefill = {
      ...suggestion,
      title: suggestion.title || "New client intake",
      jurisdiction: suggestion.jurisdiction || "unspecified",
      partyRole: link.partyRole,
    };

    parallelParsed = parseAdaptiveTurnJson(firstTurn.adaptiveContent);

    console.info("client-intake first turn (parallel)", {
      linkId: link.id,
      casePrefillMs: intakeTiming.casePrefillMs,
      adaptiveMs: intakeTiming.adaptiveMs,
    });
  }

  if (!prefill) {
    throw new Error("Start by describing what happened in a few sentences.");
  }

  const claimTypes = prefill.claimTypes ?? [];
  const catalog = catalogForPrefill(prefill, link.partyRole);

  if (input.answer) {
    const question = catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
    });

    const mergeResult = await provider.generateCompletion(
      [
        { role: "system", content: "Return strict JSON only." },
        {
          role: "user",
          content: buildAdaptiveAnswerMergePrompt({
            questionId: input.answer.questionId,
            question: question?.prompt ?? input.answer.questionId,
            answer: input.answer.answer,
            existingFacts: accumulated.facts.map((f) => f.statement),
          }),
        },
      ],
      { temperature: 0.2, maxTokens: 2048 },
    );

    let merged: {
      factsToAdd?: Array<{ statement: string; category: string }>;
      timelineToAdd?: Array<{ date: string | null; title: string; description: string }>;
    } = {};
    try {
      merged = parseAiJson(mergeResult.content) as typeof merged;
    } catch {
      console.warn("Client intake merge: could not parse model JSON");
    }

    accumulated = mergeAccumulated(accumulated, {
      facts: (merged.factsToAdd ?? [])
        .filter((f) => typeof f.statement === "string" && f.statement.trim())
        .map((f) => ({
          statement: f.statement.trim(),
          category: coerceFactCategory(f.category),
        })),
      timeline: (merged.timelineToAdd ?? []).map((t) => ({
        date: t.date ?? new Date().toISOString().slice(0, 10),
        title: t.title,
        description: t.description,
      })),
    });

    if (!answeredIds.includes(input.answer.questionId)) {
      answeredIds.push(input.answer.questionId);
    }
  }

  const narrative =
    input.narrative?.trim() ??
    messages
      .find((m) => m.role === "user" && m.content.startsWith("Narrative:"))
      ?.content.replace(/^Narrative:\s*/, "") ??
    accumulated.facts.map((f) => f.statement).join(" ");

  let parsed = parallelParsed;
  if (!parsed) {
    const adaptiveStarted = Date.now();
    const adaptiveResult = await provider.generateCompletion(
      [
        {
          role: "system",
          content: buildAdaptiveIntakeSystemPrompt(prefill.partyRole ?? link.partyRole),
        },
        {
          role: "user",
          content: buildAdaptiveIntakeUserPrompt({
            caseTitle: prefill.title || "New matter",
            jurisdiction: prefill.jurisdiction,
            claimTypes,
            narrative,
            priorMessages: messages,
            questionCatalog: catalog,
            answeredIds,
          }),
        },
      ],
      { temperature: 0.25, maxTokens: 2560 },
    );
    intakeTiming.adaptiveMs = Date.now() - adaptiveStarted;
    parsed = parseAdaptiveTurnJson(adaptiveResult.content);
  }

  const fallbackQuestions = catalogFallbackQuestions(catalog, answeredIds);
  const nextQuestionsResolved = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    Boolean(parsed.complete),
  );

  if (parsed.suggestedFacts?.length) {
    accumulated = mergeAccumulated(accumulated, {
      facts: parsed.suggestedFacts.map((f) => ({
        statement: f.statement,
        category: f.category,
      })),
    });
  }

  const nextCoverage = {
    answeredQuestionIds: [
      ...new Set([...answeredIds, ...(parsed.coverage?.answeredQuestionIds ?? [])]),
    ],
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  const complete = Boolean(parsed.complete);
  const phase = complete ? "complete" : "active";
  const evidenceNeeds = parsed.evidenceRequests ?? [];

  const { assistantMessage, spokenMessage } = resolveAssistantMessages({
    assistantMessage: parsed.assistantMessage,
    spokenMessage: parsed.spokenMessage ?? parsed.spokenVariant ?? null,
    complete,
    nextQuestions: nextQuestionsResolved,
  });

  messages.push({ role: "assistant", content: assistantMessage });

  const updatedLink = await prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: {
      prefill: prefill as object,
      intakeMessages: messages as object,
      intakePendingQuestions: nextQuestionsResolved as object,
      intakeCoverage: nextCoverage as object,
      intakePhase: phase,
      accumulatedIntake: accumulated as object,
      evidenceNeeds: evidenceNeeds.length ? (evidenceNeeds as object) : undefined,
      status: complete ? "COMPLETED" : "IN_PROGRESS",
    },
  });

  if (complete) {
    await finalizeClientIntakeLink(updatedLink, evidenceNeeds);
  }

  return {
    complete,
    nextQuestions: nextQuestionsResolved,
    evidenceRequests: evidenceNeeds,
    needsCaseSetup: false,
    progress: computeProgress(nextCoverage, nextQuestionsResolved.length, complete),
    assistantMessage,
    spokenMessage,
    transcript: buildIntakeTranscript(messages),
    intakeTiming: Object.keys(intakeTiming).length ? intakeTiming : undefined,
  };
}

export async function getPublicIntakeMeta(link: ClientIntakeLink) {
  const [withPin, voice, intakeAvailable, org, matter, intakeSession] =
    await Promise.all([
      ensureClientIntakeVoicePin(link),
      getPublicVoiceIntakeConfig(),
      isPlatformClientIntakeAiConfigured(),
      prisma.organization.findUnique({
        where: { id: link.organizationId },
        select: { name: true },
      }),
      link.caseId
        ? prisma.case.findUnique({
            where: { id: link.caseId },
            select: { title: true },
          })
        : Promise.resolve(null),
      link.caseId
        ? prisma.intakeSession.findUnique({
            where: { caseId: link.caseId },
            select: { messages: true },
          })
        : Promise.resolve(null),
    ]);

  const caseTitle = matter?.title ?? null;

  const documentUploadEnabled =
    clientIntakeLinkAllowsDocumentUpload(withPin) && isSupabaseAdminConfigured();

  let transcriptMessages = (withPin.intakeMessages as ClientIntakeSessionMessage[]) ?? [];
  if (intakeSession?.messages) {
    transcriptMessages = intakeSession.messages as ClientIntakeSessionMessage[];
  }

  return {
    firmName: org?.name ?? "Your law firm",
    caseTitle,
    documentUploadEnabled,
    label: withPin.label,
    status: withPin.status,
    phase: withPin.intakePhase,
    partyRole: withPin.partyRole,
    complete: withPin.status === "COMPLETED" || withPin.intakePhase === "complete",
    pendingQuestions:
      (withPin.intakePendingQuestions as ClientIntakeQuestion[]) ?? [],
    evidenceNeeds: (withPin.evidenceNeeds as EvidenceNeed[]) ?? [],
    progress:
      withPin.intakePhase === "complete"
        ? 100
        : computeProgress(
            withPin.intakeCoverage as { answeredQuestionIds?: string[] } | null,
            ((withPin.intakePendingQuestions as ClientIntakeQuestion[]) ?? []).length,
            false,
          ),
    intakeAvailable,
    transcript: buildIntakeTranscript(transcriptMessages),
    voice: voice.phoneEnabled
      ? {
          phoneNumber: voice.phoneNumber,
          voicePin: withPin.voicePin,
          phoneWebhookUrl: twilioIntakeWebhookUrl(withPin.token),
          ttsAvailable: voice.ttsAvailable,
          sttAvailable: voice.sttAvailable,
        }
      : {
          phoneNumber: null as string | null,
          voicePin: null as string | null,
          phoneWebhookUrl: null as string | null,
          ttsAvailable: voice.ttsAvailable,
          sttAvailable: voice.sttAvailable,
          browserOnly: true,
        },
  };
}