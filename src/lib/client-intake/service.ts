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
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "@/lib/ai/adaptive-intake-prompts";
import {
  getDefendantIntakeQuestions,
  getIntakeQuestionsForClaims,
} from "@/lib/legal/intake-requirements";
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
import {
  hasUsableAdaptiveTurn,
  parseAdaptiveTurnJson,
} from "@/lib/adaptive-intake/parse-adaptive-turn";
import { isRetryableAiCompletionError } from "@/lib/ai/completion-retry";
import type { IAiProvider } from "@/lib/ai/provider";
import {
  generateAdaptiveCompletion,
  retryAdaptiveCompletionAsJson,
  type AdaptiveStreamCallbacks,
} from "@/lib/adaptive-intake/stream-adaptive-completion";
import { scheduleAfter } from "@/lib/server/schedule-after";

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

function parsePrefillFromCaseContent(
  caseContent: string,
  partyRole: ClientIntakeLink["partyRole"],
): ClientIntakePrefill {
  let suggestion;
  try {
    suggestion = normalizeCaseIntake(parseCompletionJson<unknown>(caseContent));
  } catch {
    console.warn("Client intake case prefill: could not parse model JSON");
    suggestion = normalizeCaseIntake({
      title: "New client intake",
      claimTypes: [],
    });
  }
  return {
    ...suggestion,
    title: suggestion.title || "New client intake",
    jurisdiction: suggestion.jurisdiction || "unspecified",
    partyRole,
  };
}

export async function runClientIntakeTurn(
  link: ClientIntakeLink,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
  options?: {
    streamCallbacks?: AdaptiveStreamCallbacks;
    schedulePostTask?: (task: () => Promise<void> | void) => void;
  },
) {
  if (link.caseId) {
    const result = await runAdaptiveIntakeTurn(link.caseId, link.organizationId, input, {
      getProvider: () => resolvePlatformClientIntakeProvider(),
      streamCallbacks: options?.streamCallbacks,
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
          lastAccessedAt: new Date(),
          status: link.status === "PENDING" ? "IN_PROGRESS" : link.status,
          intakePhase: "active",
          evidenceNeeds: evidenceNeeds.length ? (evidenceNeeds as object) : undefined,
        },
        select: { id: true },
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

  return runStandaloneClientIntakeTurn(link, input, options);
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

async function runFirstTurnAdaptiveAndCasePrefill(
  provider: IAiProvider,
  linkId: string,
  narrativeTrim: string,
  partyRole: ClientIntakeLink["partyRole"],
  messages: ClientIntakeSessionMessage[],
  interimCatalog: ReturnType<typeof catalogForPrefill>,
  answeredIds: string[],
  streamCallbacks?: AdaptiveStreamCallbacks,
): Promise<{
  adaptiveContent: string;
  adaptiveMs: number;
  caseContent: string | null;
  casePrefillMs?: number;
  pendingCasePrefill: Promise<string | null> | null;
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
  const adaptiveOptions = { temperature: 0.25, maxTokens: 4096 };

  const caseStarted = Date.now();
  let settledCaseContent: string | null = null;
  let settledCaseMs: number | undefined;
  let caseSettled = false;

  // Start case prefill concurrently, but never block the conversational reply if adaptive finishes first.
  const casePromise: Promise<string | null> = provider
    .generateCompletion(caseMessages, caseOptions)
    .then((res) => {
      settledCaseContent = res.content;
      settledCaseMs = Date.now() - caseStarted;
      caseSettled = true;
      return res.content;
    })
    .catch((err) => {
      caseSettled = true;
      console.warn("client-intake case prefill failed; keeping interim prefill", {
        linkId,
        message: err instanceof Error ? err.message : String(err),
      });
      return null;
    });

  const adaptiveStarted = Date.now();
  const resolveWithRetry = async (initialContent: string) => {
    const initialParsed = parseAdaptiveTurnJson(initialContent);
    if (hasUsableAdaptiveTurn(initialParsed)) {
      return initialContent;
    }
    try {
      const retryResult = await retryAdaptiveCompletionAsJson(
        provider,
        adaptiveMessages,
        adaptiveOptions,
      );
      if (hasUsableAdaptiveTurn(parseAdaptiveTurnJson(retryResult.content))) {
        return retryResult.content;
      }
    } catch (retryErr) {
      console.warn("client-intake first turn JSON retry failed", {
        linkId,
        message: retryErr instanceof Error ? retryErr.message : String(retryErr),
      });
    }
    return initialContent;
  };

  try {
    const adaptiveResult = await generateAdaptiveCompletion(
      provider,
      adaptiveMessages,
      adaptiveOptions,
      streamCallbacks,
    );
    const adaptiveContent = await resolveWithRetry(adaptiveResult.content);
    const adaptiveMs = Date.now() - adaptiveStarted;
    return {
      adaptiveContent,
      adaptiveMs,
      caseContent: caseSettled ? settledCaseContent : null,
      casePrefillMs: settledCaseMs,
      pendingCasePrefill: caseSettled ? null : casePromise,
      parallelFirstTurn: true,
    };
  } catch (parallelError) {
    if (!isRetryableAiCompletionError(parallelError)) {
      throw parallelError;
    }
    console.warn("client-intake first turn: parallel AI failed; retrying adaptive sequentially", {
      linkId,
    });
    const seqAdaptiveStarted = Date.now();
    const adaptiveResult = await generateAdaptiveCompletion(
      provider,
      adaptiveMessages,
      adaptiveOptions,
      streamCallbacks,
    );
    const adaptiveContent = await resolveWithRetry(adaptiveResult.content);
    const adaptiveMs = Date.now() - seqAdaptiveStarted;
    return {
      adaptiveContent,
      adaptiveMs,
      caseContent: caseSettled ? settledCaseContent : null,
      casePrefillMs: settledCaseMs,
      pendingCasePrefill: caseSettled ? null : casePromise,
      parallelFirstTurn: false,
    };
  }
}

async function runStandaloneClientIntakeTurn(
  link: ClientIntakeLink,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
  options?: {
    streamCallbacks?: AdaptiveStreamCallbacks;
    schedulePostTask?: (task: () => Promise<void> | void) => void;
  },
) {
  const messages = [...((link.intakeMessages as ClientIntakeSessionMessage[]) ?? [])];
  const coverage = (link.intakeCoverage as { answeredQuestionIds?: string[] }) ?? {
    answeredQuestionIds: [],
  };
  const answeredIds = [...(coverage.answeredQuestionIds ?? [])];
  const priorPendingQuestions =
    (link.intakePendingQuestions as ClientIntakeQuestion[] | null) ?? [];
  let prefill = link.prefill as ClientIntakePrefill | null;
  let accumulated = readAccumulated(link);
  let firstTurnParsed: ReturnType<typeof parseAdaptiveTurnJson> | null = null;
  let pendingCasePrefill: Promise<string | null> | null = null;
  const intakeTiming: ClientIntakeTurnTiming = {};

  const provider = await resolvePlatformClientIntakeProvider();

  if (input.narrative?.trim() && !prefill) {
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

    const firstTurn = await runFirstTurnAdaptiveAndCasePrefill(
      provider,
      link.id,
      narrativeTrim,
      partyRole,
      messages,
      interimCatalog,
      answeredIds,
      options?.streamCallbacks,
    );
    intakeTiming.parallelFirstTurn = firstTurn.parallelFirstTurn;
    intakeTiming.casePrefillMs = firstTurn.casePrefillMs;
    intakeTiming.adaptiveMs = firstTurn.adaptiveMs;

    prefill = firstTurn.caseContent
      ? parsePrefillFromCaseContent(firstTurn.caseContent, link.partyRole)
      : interimPrefill;
    pendingCasePrefill = firstTurn.pendingCasePrefill;

    firstTurnParsed = parseAdaptiveTurnJson(firstTurn.adaptiveContent);

    console.info("client-intake first turn", {
      linkId: link.id,
      casePrefillMs: intakeTiming.casePrefillMs ?? "deferred",
      adaptiveMs: intakeTiming.adaptiveMs,
    });
  } else if (input.narrative?.trim()) {
    messages.push({ role: "user", content: `Narrative: ${input.narrative.trim()}` });
  }

  if (!prefill) {
    throw new Error("Start by describing what happened in a few sentences.");
  }

  const claimTypes = prefill.claimTypes ?? [];
  const catalog = catalogForPrefill(prefill, link.partyRole);

  if (input.answer) {
    const question =
      priorPendingQuestions.find((q) => q.id === input.answer!.questionId) ??
      catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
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

  let parsed = firstTurnParsed;
  if (!parsed) {
    const knownParties = [
      prefill.plaintiff?.trim() ? `Plaintiff: ${prefill.plaintiff.trim()}` : null,
      prefill.defendant?.trim() ? `Defendant: ${prefill.defendant.trim()}` : null,
      prefill.opposingParty?.trim() &&
      prefill.opposingParty.trim() !== prefill.defendant?.trim()
        ? `Opposing party: ${prefill.opposingParty.trim()}`
        : null,
    ].filter((item): item is string => Boolean(item));

    const knownFacts = [
      ...accumulated.facts.map((f) => f.statement.trim()).filter(Boolean),
      ...accumulated.damages.map(
        (d) =>
          `Damage (${d.category}): $${d.amount}${d.description?.trim() ? ` — ${d.description.trim()}` : ""}`,
      ),
    ];

    const adaptiveMessages = [
      {
        role: "system" as const,
        content: buildAdaptiveIntakeSystemPrompt(prefill.partyRole ?? link.partyRole),
      },
      {
        role: "user" as const,
        content: buildAdaptiveIntakeUserPrompt({
          caseTitle: prefill.title || "New matter",
          jurisdiction: prefill.jurisdiction,
          claimTypes,
          narrative,
          priorMessages: messages,
          questionCatalog: catalog,
          answeredIds,
          knownParties,
          knownFacts,
        }),
      },
    ];
    const adaptiveOptions = { temperature: 0.25, maxTokens: 4096 };

    const adaptiveStarted = Date.now();
    const adaptiveResult = await generateAdaptiveCompletion(
      provider,
      adaptiveMessages,
      adaptiveOptions,
      options?.streamCallbacks,
    );
    parsed = parseAdaptiveTurnJson(adaptiveResult.content);
    if (!hasUsableAdaptiveTurn(parsed)) {
      try {
        const retryResult = await retryAdaptiveCompletionAsJson(
          provider,
          adaptiveMessages,
          adaptiveOptions,
        );
        const retryParsed = parseAdaptiveTurnJson(retryResult.content);
        if (hasUsableAdaptiveTurn(retryParsed)) {
          parsed = retryParsed;
        }
      } catch (retryErr) {
        console.warn("client-intake follow-up JSON retry failed", {
          linkId: link.id,
          message: retryErr instanceof Error ? retryErr.message : String(retryErr),
        });
      }
    }
    intakeTiming.adaptiveMs = Date.now() - adaptiveStarted;
  }

  const nextCoverage = {
    answeredQuestionIds: [
      ...new Set([...answeredIds, ...(parsed.coverage?.answeredQuestionIds ?? [])]),
    ],
    missingCategories: parsed.coverage?.missingCategories ?? [],
  };

  const fallbackQuestions = catalogFallbackQuestions(
    catalog,
    nextCoverage.answeredQuestionIds,
  );
  const allCatalogCovered =
    catalog.length > 0 &&
    catalog.every((q) => nextCoverage.answeredQuestionIds.includes(q.id));
  const preliminaryComplete = Boolean(parsed.complete) || allCatalogCovered;
  const nextQuestionsResolved = normalizeNextQuestions(
    parsed.nextQuestions,
    fallbackQuestions,
    preliminaryComplete,
    nextCoverage.answeredQuestionIds,
  );

  const factsToAdd = (parsed.suggestedFacts ?? [])
    .filter((f) => typeof f.statement === "string" && f.statement.trim())
    .map((f) => ({
      statement: f.statement.trim(),
      category: coerceFactCategory(f.category),
    }));
  const timelineToAdd = (parsed.suggestedTimeline ?? [])
    .filter((t) => typeof t.title === "string" && t.title.trim())
    .map((t) => ({
      date: t.date ?? new Date().toISOString().slice(0, 10),
      title: t.title.trim(),
      description: typeof t.description === "string" ? t.description.trim() : "",
    }));

  if (factsToAdd.length || timelineToAdd.length) {
    accumulated = mergeAccumulated(accumulated, {
      facts: factsToAdd,
      timeline: timelineToAdd,
    });
  }

  const complete =
    preliminaryComplete || (nextQuestionsResolved.length === 0 && allCatalogCovered);
  const phase = complete ? "complete" : "active";
  const evidenceNeeds = parsed.evidenceRequests ?? [];

  // If the first turn completed intake immediately and casePrefill is still in flight,
  // wait for it now so finalizeClientIntakeLink creates the case with full extracted metadata.
  if (complete && pendingCasePrefill) {
    const resolvedCaseContent = await pendingCasePrefill;
    if (resolvedCaseContent) {
      prefill = parsePrefillFromCaseContent(resolvedCaseContent, link.partyRole);
    }
    pendingCasePrefill = null;
  }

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
      lastAccessedAt: new Date(),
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

  if (pendingCasePrefill) {
    const deferredCasePromise = pendingCasePrefill;
    const linkId = link.id;
    const partyRole = link.partyRole;
    const persistDeferredPrefill = async () => {
      const resolvedCaseContent = await deferredCasePromise;
      if (!resolvedCaseContent) return;
      const resolvedPrefill = parsePrefillFromCaseContent(resolvedCaseContent, partyRole);
      await prisma.clientIntakeLink.update({
        where: { id: linkId },
        data: { prefill: resolvedPrefill as object },
        select: { id: true },
      });
    };
    if (options?.schedulePostTask) {
      options.schedulePostTask(persistDeferredPrefill);
    } else {
      scheduleAfter(persistDeferredPrefill, "client-intake case prefill");
    }
  }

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
          phoneWebhookUrl: await twilioIntakeWebhookUrl(withPin.token),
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