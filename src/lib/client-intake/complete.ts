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
import { formatIntakeContactFact } from "@/lib/client-intake/contact";
import {
  intakeKindLabel,
  isWitnessIntakeKind,
} from "@/lib/client-intake/intake-kind";
import { resolveCaseIntakeCaption } from "@/lib/legal/case-caption";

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
  contactFact?: string | null,
): FactsIntakeSuggestion {
  const facts = accumulated.facts.map((f) => ({
    statement: f.statement,
    date: f.date ?? undefined,
    category: f.category,
  }));
  if (
    contactFact &&
    !facts.some((f) => f.statement.trim() === contactFact.trim())
  ) {
    facts.unshift({
      statement: contactFact,
      date: undefined,
      category: "BACKGROUND",
    });
  }
  return {
    facts,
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

const FIRM_PORTAL_PLACEHOLDER_EMAIL = "firm-portal@intake.lawstack";

async function resolveCompletionNotificationRecipients(
  link: ClientIntakeLink,
): Promise<string[]> {
  const creatorEmail = link.createdByEmail?.trim();
  const isFirmPortalPlaceholder =
    link.source === "FIRM_PORTAL" ||
    !creatorEmail ||
    creatorEmail.toLowerCase() === FIRM_PORTAL_PLACEHOLDER_EMAIL;

  if (!isFirmPortalPlaceholder && creatorEmail.includes("@")) {
    return [creatorEmail];
  }

  const members = await prisma.orgMember.findMany({
    where: {
      organizationId: link.organizationId,
      role: { in: ["OWNER", "ADMIN"] },
    },
    orderBy: { createdAt: "asc" },
    take: 5,
    select: { email: true },
  });

  const emails = Array.from(
    new Set(
      members
        .map((m) => m.email?.trim())
        .filter((email): email is string => Boolean(email && email.includes("@"))),
    ),
  );
  if (emails.length > 0) return emails;

  const fallbackMember = await prisma.orgMember.findFirst({
    where: { organizationId: link.organizationId },
    orderBy: { createdAt: "asc" },
    select: { email: true },
  });
  const fallback = fallbackMember?.email?.trim();
  return fallback && fallback.includes("@") ? [fallback] : [];
}

async function notifyAttorneyIntakeCompleted(params: {
  link: ClientIntakeLink;
  caseId: string;
  caseTitle: string;
  accumulated: AccumulatedClientIntake;
  evidenceNeeds: EvidenceNeed[];
}) {
  const recipients = await resolveCompletionNotificationRecipients(params.link);
  if (recipients.length === 0) return;

  try {
    const org = await prisma.organization.findUnique({
      where: { id: params.link.organizationId },
      select: { name: true },
    });

    await Promise.allSettled(
      recipients.map((recipient) =>
        sendClientIntakeCompletedEmail({
          to: recipient,
          caseId: params.caseId,
          caseTitle: params.caseTitle,
          clientLabel: params.link.label,
          clientName: params.link.clientName,
          clientEmail: params.link.clientEmail,
          clientPhone: params.link.clientPhone,
          firmName: org?.name ?? null,
          factsCount: params.accumulated.facts.length,
          timelineCount: params.accumulated.timeline.length,
          witnessesCount: params.accumulated.witnesses.length,
          damagesCount: params.accumulated.damages.length,
          evidenceRequests: params.evidenceNeeds
            .map((item) => item.title?.trim())
            .filter((item): item is string => Boolean(item)),
        }),
      ),
    );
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

async function ensureWitnessRecordForIntake(link: ClientIntakeLink) {
  if (!link.caseId || !isWitnessIntakeKind(link.kind)) return;
  const witnessName = link.clientName?.trim() || link.label?.trim();
  if (!witnessName) return;
  const existingWitness = await prisma.witness.findFirst({
    where: { caseId: link.caseId, name: witnessName },
    select: { id: true },
  });
  if (existingWitness) return;
  await prisma.witness.create({
    data: {
      caseId: link.caseId,
      name: witnessName,
      contact:
        [link.clientEmail?.trim(), link.clientPhone?.trim()]
          .filter(Boolean)
          .join(" · ") || null,
    },
    select: { id: true },
  });
}

export async function finalizeClientIntakeLink(
  link: ClientIntakeLink,
  evidenceNeeds: EvidenceNeed[],
): Promise<{ caseId: string }> {
  const now = new Date();
  const accumulated = asAccumulated(link.accumulatedIntake);
  const contactFact = formatIntakeContactFact(link, link.kind);

  if (link.caseId && link.uploadMatterProvisionedAt) {
    const prefill = asPrefill(link.prefill);
    const usablePrefill =
      prefill && prefill.title?.trim() && prefill.jurisdiction ? prefill : null;

    const jurisdiction = usablePrefill?.jurisdiction ?? null;
    const claims =
      usablePrefill && jurisdiction
        ? buildClaimsFromPrefill(usablePrefill, jurisdiction)
        : [];
    const partyRole = (usablePrefill?.partyRole ?? link.partyRole) as PartyRole;
    const clientName = link.clientName?.trim() || null;
    const existingCase = await prisma.case.findUnique({
      where: { id: link.caseId },
      select: { title: true, plaintiff: true, defendant: true, opposingParty: true },
    });
    const caption = resolveCaseIntakeCaption({
      title: usablePrefill?.title?.trim() || existingCase?.title,
      plaintiff: usablePrefill?.plaintiff?.trim() || existingCase?.plaintiff,
      defendant: usablePrefill?.defendant?.trim() || existingCase?.defendant,
      opposingParty:
        usablePrefill?.opposingParty?.trim() || existingCase?.opposingParty,
      clientName,
      partyRole,
    });
    const resolvedPlaintiff =
      caption.plaintiff || (partyRole === "PLAINTIFF" ? clientName : null);
    const resolvedDefendant =
      caption.defendant || (partyRole === "DEFENDANT" ? clientName : null);

    const hasAccumulated =
      Boolean(contactFact) ||
      accumulated.facts.length > 0 ||
      accumulated.timeline.length > 0 ||
      accumulated.witnesses.length > 0 ||
      accumulated.damages.length > 0;

    const sessionRow = await prisma.intakeSession.findUnique({
      where: { caseId: link.caseId },
      select: { messages: true, pendingQuestions: true, coverage: true },
    });
    const linkMessages = (link.intakeMessages as ClientIntakeSessionMessage[]) ?? [];
    const sessionMessages =
      (sessionRow?.messages as ClientIntakeSessionMessage[] | undefined) ?? [];
    const messages = linkMessages.length > 0 ? linkMessages : sessionMessages;
    const useLinkState = linkMessages.length > 0 || Boolean(link.prefill);
    const pendingQuestions = useLinkState
      ? (link.intakePendingQuestions ?? [])
      : (sessionRow?.pendingQuestions ?? []);
    const coverage = useLinkState
      ? (link.intakeCoverage ?? {})
      : (sessionRow?.coverage ?? {});

    const minCompletedExpiry =
      link.source === "FIRM_PORTAL"
        ? new Date(now.getTime() + 30 * 86_400_000)
        : null;
    const completedExpiresAt =
      minCompletedExpiry &&
      (!link.expiresAt || link.expiresAt.getTime() < minCompletedExpiry.getTime())
        ? minCompletedExpiry
        : undefined;

    const [updatedCase] = await Promise.all([
      prisma.case.update({
        where: { id: link.caseId },
        data: {
          title: caption.title,
          plaintiff: resolvedPlaintiff,
          defendant: resolvedDefendant,
          opposingParty:
            caption.opposingParty || usablePrefill?.opposingParty || null,
          ...(usablePrefill
            ? {
                courtType: usablePrefill.courtType,
                jurisdiction: jurisdiction!,
                courtName: usablePrefill.courtName || null,
                caseNumber: usablePrefill.caseNumber || null,
                partyRole,
                guidedSmallClaims: usablePrefill.courtType === "SMALL_CLAIMS",
                ...(claims.length > 0
                  ? {
                      claims: {
                        deleteMany: {},
                        create: claims.map((claim) => ({
                          claimType: claim.claimType,
                          jurisdiction: claim.jurisdiction,
                          elements: claim.elements,
                        })),
                      },
                    }
                  : {}),
              }
            : {}),
        },
        select: { id: true, title: true },
      }),
      hasAccumulated
        ? applyFactsIntakeSuggestion(
            link.caseId,
            toFactsSuggestion(accumulated, contactFact),
          )
        : Promise.resolve(),
      prisma.intakeSession.upsert({
        where: { caseId: link.caseId },
        create: {
          caseId: link.caseId,
          messages,
          pendingQuestions,
          coverage,
          phase: "complete",
        },
        update: {
          messages,
          pendingQuestions,
          coverage,
          phase: "complete",
        },
        select: { id: true },
      }),
      prisma.clientIntakeLink.update({
        where: { id: link.id },
        data: {
          status: "COMPLETED",
          completedAt: now,
          intakePhase: "complete",
          evidenceNeeds: evidenceNeeds as object,
          ...(completedExpiresAt ? { expiresAt: completedExpiresAt } : {}),
        },
        select: { id: true },
      }),
    ]);

    await ensureWitnessRecordForIntake(link);

    scheduleAttorneyIntakeCompleted({
      link,
      caseId: link.caseId,
      caseTitle:
        updatedCase?.title ?? link.clientName ?? link.label ?? "Client Matter",
      accumulated,
      evidenceNeeds,
    });

    return { caseId: link.caseId };
  }

  if (link.caseId) {
    const [, existingCase, existingContactFact] = await Promise.all([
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
      contactFact
        ? prisma.fact.findFirst({
            where: { caseId: link.caseId, statement: contactFact },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (contactFact && !existingContactFact) {
      await prisma.fact.create({
        data: {
          caseId: link.caseId,
          statement: contactFact,
          category: "BACKGROUND",
          source:
            link.kind === "CLIENT"
              ? "Client intake contact form"
              : `${intakeKindLabel[link.kind]} intake contact form`,
        },
        select: { id: true },
      });
    }

    // Non-client intakes (witnesses, opposing parties, etc.) run their own per-link
    // conversation and attach what they share to this same matter on submission.
    const hasAccumulated =
      accumulated.facts.length > 0 ||
      accumulated.timeline.length > 0 ||
      accumulated.witnesses.length > 0 ||
      accumulated.damages.length > 0;
    if (hasAccumulated) {
      await applyFactsIntakeSuggestion(link.caseId, toFactsSuggestion(accumulated));
    }

    await ensureWitnessRecordForIntake(link);

    scheduleAttorneyIntakeCompleted({
      link,
      caseId: link.caseId,
      caseTitle: existingCase?.title ?? link.clientName ?? link.label ?? "Client Matter",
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
  const clientName = link.clientName?.trim() || null;
  const caption = resolveCaseIntakeCaption({
    title: prefill.title,
    plaintiff: prefill.plaintiff,
    defendant: prefill.defendant,
    opposingParty: prefill.opposingParty,
    clientName,
    partyRole,
  });
  const resolvedPlaintiff =
    caption.plaintiff || (partyRole === "PLAINTIFF" ? clientName : null);
  const resolvedDefendant =
    caption.defendant || (partyRole === "DEFENDANT" ? clientName : null);

  const newCase = await createCaseWithClaims({
    organizationId: link.organizationId,
    createdByUserId: link.createdByUserId,
    createdByEmail: link.createdByEmail,
    title: caption.title,
    courtType: prefill.courtType,
    jurisdiction,
    courtName: prefill.courtName || null,
    caseNumber: prefill.caseNumber || null,
    plaintiff: resolvedPlaintiff,
    defendant: resolvedDefendant,
    opposingParty: caption.opposingParty || prefill.opposingParty || null,
    partyRole,
    guidedSmallClaims: prefill.courtType === "SMALL_CLAIMS",
    claims,
  });

  const hasAccumulated =
    Boolean(contactFact) ||
    accumulated.facts.length > 0 ||
    accumulated.timeline.length > 0 ||
    accumulated.witnesses.length > 0 ||
    accumulated.damages.length > 0;

  const messages = (link.intakeMessages as ClientIntakeSessionMessage[]) ?? [];

  const minCompletedExpiry =
    link.source === "FIRM_PORTAL"
      ? new Date(now.getTime() + 30 * 86_400_000)
      : null;
  const completedExpiresAt =
    minCompletedExpiry &&
    (!link.expiresAt || link.expiresAt.getTime() < minCompletedExpiry.getTime())
      ? minCompletedExpiry
      : undefined;

  await Promise.all([
    hasAccumulated
      ? applyFactsIntakeSuggestion(newCase.id, toFactsSuggestion(accumulated, contactFact))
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
        ...(completedExpiresAt ? { expiresAt: completedExpiresAt } : {}),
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