import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createCaseWithClaims } from "@/lib/cases/create-case";
import { hasRequiredClientContact } from "@/lib/client-intake/contact";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { getOrCreateIntakeSession } from "@/lib/adaptive-intake/service";
import type { ClientIntakeSessionMessage } from "@/lib/client-intake/types";

type LinkForUploadMatter = Pick<
  ClientIntakeLink,
  | "id"
  | "organizationId"
  | "caseId"
  | "status"
  | "partyRole"
  | "clientName"
  | "label"
  | "createdByUserId"
  | "createdByEmail"
  | "uploadMatterProvisionedAt"
  | "intakeMessages"
  | "intakePendingQuestions"
  | "intakeCoverage"
  | "intakePhase"
>;

function provisionalCaseTitle(link: LinkForUploadMatter): string {
  const name = link.clientName?.trim() || link.label?.trim();
  return name ? `${name} — client intake` : "New client intake";
}

async function seedIntakeSessionFromLink(link: LinkForUploadMatter, caseId: string) {
  const messages = (link.intakeMessages as ClientIntakeSessionMessage[]) ?? [];
  if (!messages.length && !link.intakePendingQuestions && !link.intakeCoverage) {
    await getOrCreateIntakeSession(caseId);
    return;
  }
  await prisma.intakeSession.upsert({
    where: { caseId },
    create: {
      caseId,
      messages,
      pendingQuestions: link.intakePendingQuestions ?? [],
      coverage: link.intakeCoverage ?? {},
      phase: link.intakePhase || "active",
    },
    update: {
      messages,
      pendingQuestions: link.intakePendingQuestions ?? [],
      coverage: link.intakeCoverage ?? {},
      phase: link.intakePhase || "active",
    },
    select: { id: true },
  });
}

/**
 * Creates a matter for an in-progress intake link so public evidence upload can run before submit.
 * Idempotent when the link already has `caseId`.
 */
export async function ensureClientIntakeUploadMatter(
  link: LinkForUploadMatter,
): Promise<
  | { ok: true; link: ClientIntakeLink }
  | { ok: false; reason: "contact" | "storage" | "incomplete" }
> {
  if (link.status === "COMPLETED") {
    return { ok: false, reason: "incomplete" };
  }
  if (!hasRequiredClientContact(link)) {
    return { ok: false, reason: "contact" };
  }
  if (!isSupabaseAdminConfigured()) {
    return { ok: false, reason: "storage" };
  }

  if (link.caseId) {
    const refreshed = await prisma.clientIntakeLink.findUnique({ where: { id: link.id } });
    if (!refreshed) {
      return { ok: false, reason: "incomplete" };
    }
    return { ok: true, link: refreshed };
  }

  const now = new Date();
  const newCase = await createCaseWithClaims({
    organizationId: link.organizationId,
    createdByUserId: link.createdByUserId,
    createdByEmail: link.createdByEmail,
    title: provisionalCaseTitle(link),
    jurisdiction: "unspecified",
    partyRole: link.partyRole,
    guidedSmallClaims: false,
    claims: [],
  });

  const updated = await prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: {
      caseId: newCase.id,
      uploadMatterProvisionedAt: now,
      lastAccessedAt: now,
    },
  });

  await seedIntakeSessionFromLink(link, newCase.id);

  return { ok: true, link: updated };
}
