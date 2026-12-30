import { after } from "next/server";
import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createCaseWithClaims } from "@/lib/cases/create-case";
import { applyFactsIntakeSuggestion } from "@/lib/cases/apply-facts-intake";
import type { FactsIntakeSuggestion } from "@/lib/ai/intake-schemas";
import { buildClaimsFromPrefill } from "@/lib/client-intake/build-claims";
import {
  type AccumulatedClientIntake,
  type ClientIntakePrefill,
  type ClientIntakeSessionMessage,
  type EvidenceNeed,
} from "@/lib/client-intake/types";
import type { PartyRole } from "@prisma/client";
import { sendClientIntakeCompletedEmail } from "@/lib/email/senders";

function asPrefill(raw: unknown): ClientIntakePrefill | null {
  if (!raw || typeof raw !== "object") return null;
  return raw as ClientIntakePrefill;
}

function asAccumulated(raw: unknown): AccumulatedClientIntake {
  const data = (raw ?? {}) as Partial<AccumulatedClientIntake>;
  return {
    facts: Array.isArray(data.facts) ? data.facts : [],
    timeline: Array.isArray(data.timeline) ? data.timeline : [],
    witnesses: Array.isArray(data.witnesses) ? data.witnesses : [],
    damages: Array.isArray(data.damages) ? data.damages : [],
  };
}

function toFactsSuggestion(
  accumulated: AccumulatedClientIntake,
): FactsIntakeSuggestion {
  return {
    facts: accumulated.facts.map((f) => ({
      statement: f.statement,
      date: f.date ?? undefined,
      category: f.category,
    })),
    timeline: accumulated.timeline.map((t) => ({
      date: t.date,
      title: t.title,
      description: t.description ?? undefined,
    })),
    witnesses: accumulated.witnesses.map((w) => ({
      name: w.name,
      contact: w.contact ?? undefined,
      statement: w.statement ?? undefined,
    })),
    damages: accumulated.damages.map((d) => ({
      category: d.category,
      amount: d.amount,
      description: d.description ?? undefined,
    })),
    notes: "Submitted via client intake link.",
  };
}

async function notifyAttorneyIntakeCompleted(params: {
  link: ClientIntakeLink;
  caseId: string;
  caseTitle: string;
  accumulated: AccumulatedClientIntake;
  evidenceNeeds: EvidenceNeed[];
}) {
  const recipient = params.link.createdByEmail?.trim();
  if (!recipient || !recipient.includes("@")) return;

  try {
    const org = await prisma.organization.findUnique({
      where: { id: params.link.organizationId },
      select: { name: true },
    });

    await sendClientIntakeCompletedEmail({
      to: recipient,
      caseId: params.caseId,
      caseTitle: params.caseTitle,
      clientLabel: params.link.label,
      firmName: org?.name ?? null,
      factsCount: params.accumulated.facts.length,
      timelineCount: params.accumulated.timeline.length,
      witnessesCount: params.accumulated.witnesses.length,
      damagesCount: params.accumulated.damages.length,
      evidenceRequests: params.evidenceNeeds
        .map((item) => item.title?.trim())
        .filter((item): item is string => Boolean(item)),
    });
  } catch (emailError) {
    console.error("[email] Client intake completion email failed:", emailError);
  }
}

function scheduleAttorneyIntakeCompleted(
  params: Parameters<typeof notifyAttorneyIntakeCompleted>[0],
) {
  const send = () => notifyAttorneyIntakeCompleted(params);
  try {
    after(send);
  } catch {
    void send();
  }
}

export async function finalizeClientIntakeLink(
  link: ClientIntakeLink,
  evidenceNeeds: EvidenceNeed[],
): Promise<{ caseId: string }> {
  const now = new Date();
  const accumulated = asAccumulated(link.accumulatedIntake);

  if (link.caseId) {
    const [, existingCase] = await Promise.all([
      prisma.clientIntakeLink.update({
        where: { id: link.id },
        data: {
          status: "COMPLETED",
          completedAt: now,
          intakePhase: "complete",
          evidenceNeeds: evidenceNeeds as object,
        },
        select: { id: true },
      }),
      prisma.case.findUnique({
        where: { id: link.caseId },
        select: { title: true },
      }),
    ]);

    scheduleAttorneyIntakeCompleted({
      link,
      caseId: link.caseId,
      caseTitle: existingCase?.title ?? link.label ?? "Client Matter",
      accumulated,
      evidenceNeeds,
    });

    return { caseId: link.caseId };
  }

  const prefill = asPrefill(link.prefill);
  if (!prefill?.title?.trim() || !prefill.jurisdiction) {
    throw new Error("Intake incomplete — case details missing");
  }

  const jurisdiction = prefill.jurisdiction;
  const claims = buildClaimsFromPrefill(prefill, jurisdiction);
  const partyRole = (prefill.partyRole ?? link.partyRole) as PartyRole;

  const newCase = await createCaseWithClaims({
    organizationId: link.organizationId,
    createdByUserId: link.createdByUserId,
    createdByEmail: link.createdByEmail,
    title: prefill.title,
    courtType: prefill.courtType,
    jurisdiction,
    courtName: prefill.courtName || null,
    caseNumber: prefill.caseNumber || null,
    plaintiff: prefill.plaintiff || null,
    defendant: prefill.defendant || null,
    opposingParty: prefill.opposingParty || null,
    partyRole,
    guidedSmallClaims: prefill.courtType === "SMALL_CLAIMS",
    claims,
  });

  const hasAccumulated =
    accumulated.facts.length > 0 ||
    accumulated.timeline.length > 0 ||
    accumulated.witnesses.length > 0 ||
    accumulated.damages.length > 0;

  const messages = (link.intakeMessages as ClientIntakeSessionMessage[]) ?? [];

  await Promise.all([
    hasAccumulated
      ? applyFactsIntakeSuggestion(newCase.id, toFactsSuggestion(accumulated))
      : Promise.resolve(),
    prisma.intakeSession.upsert({
      where: { caseId: newCase.id },
      create: {
        caseId: newCase.id,
        messages,
        pendingQuestions: link.intakePendingQuestions ?? [],
        coverage: link.intakeCoverage ?? {},
        phase: "complete",
      },
      update: {
        messages,
        pendingQuestions: link.intakePendingQuestions ?? [],
        coverage: link.intakeCoverage ?? {},
        phase: "complete",
      },
      select: { id: true },
    }),
    prisma.clientIntakeLink.update({
      where: { id: link.id },
      data: {
        caseId: newCase.id,
        status: "COMPLETED",
        completedAt: now,
        intakePhase: "complete",
        evidenceNeeds: evidenceNeeds as object,
      },
      select: { id: true },
    }),
  ]);

  scheduleAttorneyIntakeCompleted({
    link,
    caseId: newCase.id,
    caseTitle: newCase.title,
    accumulated,
    evidenceNeeds,
  });

  return { caseId: newCase.id };
}