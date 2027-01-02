import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runAdaptiveIntakeTurn } from "@/lib/adaptive-intake/service";
import {
  buildCaseIntakeSystemPrompt,
  buildCaseIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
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
import { clientIntakeLinkCanOfferDocumentUpload } from "@/lib/client-intake/document-upload-policy";
import { ensureClientIntakeUploadMatter } from "@/lib/client-intake/intake-upload-matter";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { buildIntakeTranscript } from "@/lib/client-intake/transcript";
import { type AdaptiveTurnParsed } from "@/lib/adaptive-intake/parse-adaptive-turn";
import { isRetryableAiCompletionError } from "@/lib/ai/completion-retry";
import type { ChatMessage, IAiProvider } from "@/lib/ai/provider";
import {
  generateAdaptiveCompletion,
  parseOrRetryAdaptiveTurn,
  type AdaptiveStreamCallbacks,
} from "@/lib/adaptive-intake/stream-adaptive-completion";
import { resolveAdaptiveTurnState } from "@/lib/adaptive-intake/resolve-turn-state";
import { scheduleAfter } from "@/lib/server/schedule-after";
import {
  hasRequiredClientContact,
  type ClientIntakeContact,
} from "@/lib/client-intake/contact";
import {
  isClientPartyIntakeKind,
  usesStandaloneConversation,
  type ClientIntakeKindValue,
} from "@/lib/client-intake/intake-kind";
import {
  formatCaseCaptionTitle,
  resolveCaseIntakeCaption,
} from "@/lib/legal/case-caption";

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
  clientName?: string | null,
): ClientIntakePrefill {
  let suggestion;
  try {
    suggestion = normalizeCaseIntake(parseCompletionJson<unknown>(caseContent), {
      clientName,
      partyRole,
    });
  } catch {
    console.warn("Client intake case prefill: could not parse model JSON");
    suggestion = normalizeCaseIntake(
      {
        title: "New client intake",
        claimTypes: [],
      },
      { clientName, partyRole },
    );
  }
  return {
    ...suggestion,
    title: suggestion.title || "New client intake",
    jurisdiction: suggestion.jurisdiction || "unspecified",
    partyRole,
  };
}

function toResolvedPrefill(
  prefill: ClientIntakePrefill,
  caption: ReturnType<typeof resolveCaseIntakeCaption>,
  partyRole: ClientIntakeLink["partyRole"],
): ClientIntakePrefill {
  return {
    ...prefill,
    title: caption.title,
    plaintiff: caption.plaintiff,
    defendant: caption.defendant,
    opposingParty: caption.opposingParty || prefill.opposingParty,
    partyRole,
  };
}

/**
 * The first-turn case prefill only sees the opening narrative. If the opposing
 * party's name arrives in a later follow-up answer, the stored caption stays
 * one-sided. When intake completes with a missing party, re-extract the case
 * metadata from the full conversation so the matter gets a complete caption.
 */
async function ensureCompletePrefillCaption(params: {
  provider: IAiProvider;
  prefill: ClientIntakePrefill;
  clientName?: string | null;
  partyRole: ClientIntakeLink["partyRole"];
  messages: ClientIntakeSessionMessage[];
  facts: Array<{ statement: string }>;
}): Promise<ClientIntakePrefill> {
  const { provider, prefill, clientName, partyRole, messages, facts } = params;
  const current = resolveCaseIntakeCaption({
    title: prefill.title,
    plaintiff: prefill.plaintiff,
    defendant: prefill.defendant,
    opposingParty: prefill.opposingParty,
    clientName,
    partyRole,
  });

  if (current.plaintiff && current.defendant) {
    return toResolvedPrefill(prefill, current, partyRole);
  }

  const conversation = [
    ...messages
      .filter((message) => message.role === "user")
      .map((message) => message.content.trim())
      .filter(Boolean),
    ...facts.map((fact) => fact.statement.trim()).filter(Boolean),
  ].join("\n\n");
  if (!conversation) {
    return toResolvedPrefill(prefill, current, partyRole);
  }

  try {
    const response = await provider.generateCompletion(
      [
        { role: "system", content: buildCaseIntakeSystemPrompt() },
        {
          role: "user",
          content: buildCaseIntakeUserPrompt(conversation, {
            clientName: clientName ?? null,
            partyRole,
          }),
        },
      ],
      { temperature: 0.2, maxTokens: 1024 },
    );
    const extracted = normalizeCaseIntake(
      parseCompletionJson<unknown>(response.content),
      { clientName, partyRole },
    );
    const merged = resolveCaseIntakeCaption({
      title:
        extracted.title && extracted.title !== "New client intake"
          ? extracted.title
          : current.title,
      plaintiff: current.plaintiff || extracted.plaintiff,
      defendant: current.defendant || extracted.defendant,
      opposingParty:
        current.opposingParty || extracted.opposingParty || prefill.opposingParty,
      clientName,
      partyRole,
    });
    return toResolvedPrefill(prefill, merged, partyRole);
  } catch (error) {
    console.warn("Client intake caption refresh failed; keeping existing prefill", {
      message: error instanceof Error ? error.message : String(error),
    });
    return toResolvedPrefill(prefill, current, partyRole);
  }
}

async function shouldUseCaseLinkedIntakeSession(link: ClientIntakeLink): Promise<boolean> {
  if (!link.caseId) return false;
  if (usesStandaloneConversation(link.kind)) return false;
  if (!link.uploadMatterProvisionedAt) return true;

  // Links with an upload matter auto-provisioned mid-intake keep their own per-link
  // conversation so the provisional case can be finalized from link.prefill. If this
  // link was already talking on the shared case session (older in-flight intakes),
  // continue there instead of starting a second conversation.
  if (link.prefill) return false;
  if (Array.isArray(link.intakeMessages) && link.intakeMessages.length > 0) {
    return false;
  }
  const session = await prisma.intakeSession.findUnique({
    where: { caseId: link.caseId },
    select: { messages: true },
  });
  const messages = Array.isArray(session?.messages) ? session.messages : [];
  return messages.length > 0;
}

function throwIfTurnAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const err = new Error("Turn interrupted.");
  err.name = "AbortError";
  throw err;
}

export async function runClientIntakeTurn(
  link: ClientIntakeLink,
  input: { narrative?: string; answer?: { questionId: string; answer: string } },
  options?: {
    streamCallbacks?: AdaptiveStreamCallbacks;
    schedulePostTask?: (task: () => Promise<void> | void) => void;
    signal?: AbortSignal;
  },
) {
  throwIfTurnAborted(options?.signal);
  if (link.caseId && (await shouldUseCaseLinkedIntakeSession(link))) {
    const result = await runAdaptiveIntakeTurn(link.caseId, link.organizationId, input, {
      getProvider: () => resolvePlatformClientIntakeProvider(),
      streamCallbacks: options?.streamCallbacks,
      intakeKind: link.kind,
      signal: options?.signal,
    });
    throwIfTurnAborted(options?.signal);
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
  clientName?: string | null,
  streamCallbacks?: AdaptiveStreamCallbacks,
  intakeKind: ClientIntakeKindValue = "CLIENT",
  signal?: AbortSignal,
  uploadedDocuments?: string[],
): Promise<{
  adaptiveContent: string;
  adaptiveMessages: ChatMessage[];
  adaptiveOptions: { temperature: number; maxTokens: number; signal?: AbortSignal };
  adaptiveMs: number;
  caseContent: string | null;
  casePrefillMs?: number;
  pendingCasePrefill: Promise<string | null> | null;
  parallelFirstTurn: boolean;
}> {
  throwIfTurnAborted(signal);
  const caseMessages = [
    { role: "system" as const, content: buildCaseIntakeSystemPrompt() },
    {
      role: "user" as const,
      content: buildCaseIntakeUserPrompt(narrativeTrim, {
        clientName: clientName ?? null,
        partyRole,
      }),
    },
  ];
  const knownParties = clientName?.trim()
    ? [`Client (${partyRole === "DEFENDANT" ? "Defendant" : "Plaintiff"}): ${clientName.trim()}`]
    : undefined;
  const adaptiveMessages: ChatMessage[] = [
    {
      role: "system" as const,
      content: buildAdaptiveIntakeSystemPrompt(partyRole, intakeKind),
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
        knownParties,
        uploadedDocuments,
      }),
    },
  ];
  const caseOptions = { temperature: 0.2, maxTokens: 1536, signal };
  const adaptiveOptions = { temperature: 0.25, maxTokens: 4096, signal };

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
      if (!signal?.aborted) {
        console.warn("client-intake case prefill failed; keeping interim prefill", {
          linkId,
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return null;
    });

  const adaptiveStarted = Date.now();
  try {
    const adaptiveResult = await generateAdaptiveCompletion(
      provider,
      adaptiveMessages,
      adaptiveOptions,
      streamCallbacks,
    );
    const adaptiveMs = Date.now() - adaptiveStarted;
    return {
      adaptiveContent: adaptiveResult.content,
      adaptiveMessages,
      adaptiveOptions,
      adaptiveMs,
      caseContent: caseSettled ? settledCaseContent : null,
      casePrefillMs: settledCaseMs,
      pendingCasePrefill: caseSettled ? null : casePromise,
      parallelFirstTurn: true,
    };
  } catch (parallelError) {
    if (signal?.aborted || !isRetryableAiCompletionError(parallelError)) {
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
    const adaptiveMs = Date.now() - seqAdaptiveStarted;
    return {
      adaptiveContent: adaptiveResult.content,
      adaptiveMessages,
      adaptiveOptions,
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
    signal?: AbortSignal;
  },
) {
  const signal = options?.signal;
  throwIfTurnAborted(signal);

  const messages = [...((link.intakeMessages as ClientIntakeSessionMessage[]) ?? [])];
  const coverage = (link.intakeCoverage as { answeredQuestionIds?: string[] }) ?? {
    answeredQuestionIds: [],
  };
  const answeredIds = [...(coverage.answeredQuestionIds ?? [])];
  const priorPendingQuestions =
    (link.intakePendingQuestions as ClientIntakeQuestion[] | null) ?? [];
  let prefill = link.prefill as ClientIntakePrefill | null;
  let accumulated = readAccumulated(link);
  let firstTurnParsed: AdaptiveTurnParsed | null = null;
  let pendingCasePrefill: Promise<string | null> | null = null;
  const intakeTiming: ClientIntakeTurnTiming = {};

  const [provider, uploadedRows] = await Promise.all([
    resolvePlatformClientIntakeProvider(),
    link.caseId
      ? prisma.evidence.findMany({
          where: {
            caseId: link.caseId,
            metadata: {
              path: ["clientIntakeLinkId"],
              equals: link.id,
            },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: { title: true, type: true },
        })
      : Promise.resolve([]),
  ]);
  throwIfTurnAborted(signal);

  const uploadedDocuments = uploadedRows
    .map((row) => (row.title?.trim() ? `${row.title.trim()} (${row.type})` : null))
    .filter((item): item is string => Boolean(item));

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
      link.clientName,
      options?.streamCallbacks,
      link.kind,
      signal,
      uploadedDocuments,
    );
    intakeTiming.parallelFirstTurn = firstTurn.parallelFirstTurn;
    intakeTiming.casePrefillMs = firstTurn.casePrefillMs;
    intakeTiming.adaptiveMs = firstTurn.adaptiveMs;

    prefill = firstTurn.caseContent
      ? parsePrefillFromCaseContent(
          firstTurn.caseContent,
          link.partyRole,
          link.clientName,
        )
      : interimPrefill;
    pendingCasePrefill = firstTurn.pendingCasePrefill;

    firstTurnParsed = await parseOrRetryAdaptiveTurn({
      provider,
      messages: firstTurn.adaptiveMessages,
      options: firstTurn.adaptiveOptions,
      rawContent: firstTurn.adaptiveContent,
    });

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

  const pendingQuestionId = input.answer?.questionId ?? null;
  if (input.answer) {
    const question =
      priorPendingQuestions.find((q) => q.id === input.answer!.questionId) ??
      catalog.find((q) => q.id === input.answer!.questionId);
    messages.push({
      role: "user",
      content: `Q (${input.answer.questionId}): ${question?.prompt ?? input.answer.questionId}\nA: ${input.answer.answer}`,
    });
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
      link.clientName?.trim()
        ? `Client (${(prefill.partyRole ?? link.partyRole) === "DEFENDANT" ? "Defendant" : "Plaintiff"}): ${link.clientName.trim()}`
        : null,
      prefill.plaintiff?.trim() && prefill.plaintiff.trim() !== link.clientName?.trim()
        ? `Plaintiff: ${prefill.plaintiff.trim()}`
        : null,
      prefill.defendant?.trim() && prefill.defendant.trim() !== link.clientName?.trim()
        ? `Defendant: ${prefill.defendant.trim()}`
        : null,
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

    const adaptiveStarted = Date.now();
    const adaptiveMessages: ChatMessage[] = [
      {
        role: "system",
        content: buildAdaptiveIntakeSystemPrompt(
          prefill.partyRole ?? link.partyRole,
          link.kind,
        ),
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
          knownParties,
          knownFacts,
          uploadedDocuments,
        }),
      },
    ];
    const adaptiveOptions = { temperature: 0.25, maxTokens: 4096, signal };
    const adaptiveResult = await generateAdaptiveCompletion(
      provider,
      adaptiveMessages,
      adaptiveOptions,
      options?.streamCallbacks,
    );
    parsed = await parseOrRetryAdaptiveTurn({
      provider,
      messages: adaptiveMessages,
      options: adaptiveOptions,
      rawContent: adaptiveResult.content,
    });
    intakeTiming.adaptiveMs = Date.now() - adaptiveStarted;
  }

  throwIfTurnAborted(signal);

  const {
    complete,
    nextQuestions: nextQuestionsResolved,
    nextCoverage,
    assistantMessage,
    spokenMessage,
  } = resolveAdaptiveTurnState({
    parsed,
    catalog,
    answeredIds,
    pendingQuestionId,
  });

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

  const phase = complete ? "complete" : "active";
  const evidenceNeeds = parsed.evidenceRequests ?? [];

  // If the first turn completed intake immediately and casePrefill is still in flight,
  // wait for it now so finalizeClientIntakeLink creates the case with full extracted metadata.
  if (complete && pendingCasePrefill) {
    const resolvedCaseContent = await pendingCasePrefill;
    throwIfTurnAborted(signal);
    if (resolvedCaseContent) {
      prefill = parsePrefillFromCaseContent(
        resolvedCaseContent,
        link.partyRole,
        link.clientName,
      );
    }
    pendingCasePrefill = null;
  }

  if (complete && isClientPartyIntakeKind(link.kind)) {
    prefill = await ensureCompletePrefillCaption({
      provider,
      prefill,
      clientName: link.clientName,
      partyRole: prefill.partyRole ?? link.partyRole,
      messages,
      facts: accumulated.facts,
    });
    throwIfTurnAborted(signal);
  }

  messages.push({ role: "assistant", content: assistantMessage });

  // Keep standalone intakes in IN_PROGRESS until finalizeClientIntakeLink creates
  // the matter and sets status=COMPLETED + completedAt + caseId, so the law firm
  // never sees an incomplete or half-finalized public intake.
  const updatedLink = await prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: {
      lastAccessedAt: new Date(),
      prefill: prefill as object,
      intakeMessages: messages as object,
      intakePendingQuestions: nextQuestionsResolved as object,
      intakeCoverage: nextCoverage as object,
      intakePhase: complete ? "active" : phase,
      accumulatedIntake: accumulated as object,
      evidenceNeeds: evidenceNeeds.length ? (evidenceNeeds as object) : undefined,
      status: "IN_PROGRESS",
    },
  });

  if (pendingCasePrefill) {
    const deferredCasePromise = pendingCasePrefill;
    const linkId = link.id;
    const partyRole = link.partyRole;
    const persistDeferredPrefill = async () => {
      const resolvedCaseContent = await deferredCasePromise;
      if (!resolvedCaseContent) return;
      const resolvedPrefill = parsePrefillFromCaseContent(
        resolvedCaseContent,
        partyRole,
        updatedLink.clientName,
      );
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

export async function savePublicIntakeContact(
  link: ClientIntakeLink,
  contact: ClientIntakeContact,
): Promise<ClientIntakeLink> {
  const emailChanged =
    (link.clientEmail?.trim().toLowerCase() ?? "") !== contact.email;
  const needsPublicExpiry = link.source === "FIRM_PORTAL" && !link.expiresAt;
  const updated = await prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: {
      clientName: contact.name,
      clientEmail: contact.email,
      clientPhone: contact.phone,
      ...(link.label?.trim() ? {} : { label: contact.name }),
      ...(needsPublicExpiry
        ? { expiresAt: new Date(Date.now() + 30 * 86_400_000) }
        : {}),
      ...(link.source === "FIRM_PORTAL" && emailChanged
        ? { expiryWarningSentAt: null }
        : {}),
      lastAccessedAt: new Date(),
    },
  });

  const provisioned = await ensureClientIntakeUploadMatter(updated);
  return provisioned.ok ? provisioned.link : updated;
}

export async function getPublicIntakeMeta(link: ClientIntakeLink) {
  let effectiveLink = link;
  if (
    !link.caseId &&
    link.status !== "COMPLETED" &&
    hasRequiredClientContact(link)
  ) {
    const provisioned = await ensureClientIntakeUploadMatter(link);
    if (provisioned.ok) effectiveLink = provisioned.link;
  }

  const [withPin, voice, intakeAvailable, org, matter, intakeSession, uploadedRows] =
    await Promise.all([
      ensureClientIntakeVoicePin(effectiveLink),
      getPublicVoiceIntakeConfig(),
      isPlatformClientIntakeAiConfigured(),
      prisma.organization.findUnique({
        where: { id: effectiveLink.organizationId },
        select: { name: true },
      }),
      effectiveLink.caseId
        ? prisma.case.findUnique({
            where: { id: effectiveLink.caseId },
            select: {
              title: true,
              plaintiff: true,
              defendant: true,
              opposingParty: true,
            },
          })
        : Promise.resolve(null),
      effectiveLink.caseId
        ? prisma.intakeSession.findUnique({
            where: { caseId: effectiveLink.caseId },
            select: {
              messages: true,
              pendingQuestions: true,
              coverage: true,
              phase: true,
            },
          })
        : Promise.resolve(null),
      effectiveLink.caseId
        ? prisma.evidence.findMany({
            where: {
              caseId: effectiveLink.caseId,
              metadata: {
                path: ["clientIntakeLinkId"],
                equals: effectiveLink.id,
              },
            },
            orderBy: { createdAt: "desc" },
            take: 50,
            select: { id: true, title: true, createdAt: true },
          })
        : Promise.resolve([]),
    ]);

  const isProvisionalUploadMatter =
    Boolean(withPin.uploadMatterProvisionedAt) && withPin.status !== "COMPLETED";
  const caseTitle = isProvisionalUploadMatter
    ? null
    : matter
      ? formatCaseCaptionTitle(matter)
      : null;

  const documentUploadEnabled =
    isSupabaseAdminConfigured() && clientIntakeLinkCanOfferDocumentUpload(withPin);

  const linkMessages = (withPin.intakeMessages as ClientIntakeSessionMessage[]) ?? [];
  const sessionMessages =
    (intakeSession?.messages as ClientIntakeSessionMessage[] | undefined) ?? [];
  const transcriptMessages = linkMessages.length > 0 ? linkMessages : sessionMessages;
  const useSessionState = linkMessages.length === 0 && Boolean(intakeSession);
  const pendingQuestions = useSessionState
    ? ((intakeSession?.pendingQuestions as ClientIntakeQuestion[]) ?? [])
    : ((withPin.intakePendingQuestions as ClientIntakeQuestion[]) ?? []);
  const coverage = useSessionState
    ? ((intakeSession?.coverage as { answeredQuestionIds?: string[] } | null) ?? null)
    : ((withPin.intakeCoverage as { answeredQuestionIds?: string[] } | null) ?? null);
  const intakePhase = useSessionState
    ? intakeSession?.phase || withPin.intakePhase
    : withPin.intakePhase;

  return {
    firmName: org?.name ?? "Your law firm",
    caseTitle,
    intakeKind: withPin.kind,
    source: withPin.source,
    expiresAt: withPin.expiresAt?.toISOString() ?? null,
    documentUploadEnabled,
    label: withPin.label,
    clientName: withPin.clientName ?? null,
    clientEmail: withPin.clientEmail ?? null,
    clientPhone: withPin.clientPhone ?? null,
    contactComplete: hasRequiredClientContact(withPin),
    status: withPin.status,
    phase: intakePhase,
    partyRole: withPin.partyRole,
    complete: withPin.status === "COMPLETED" || intakePhase === "complete",
    completedAt: withPin.completedAt?.toISOString() ?? null,
    uploadedDocuments: uploadedRows.map((row) => ({
      id: row.id,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
    })),
    pendingQuestions,
    evidenceNeeds: (withPin.evidenceNeeds as EvidenceNeed[]) ?? [],
    progress:
      intakePhase === "complete"
        ? 100
        : computeProgress(coverage, pendingQuestions.length, false),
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