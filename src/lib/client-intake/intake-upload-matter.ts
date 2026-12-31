import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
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

  const now = new Date();
  const title = provisionalCaseTitle(link);

  const ensured = await prisma.$transaction(async (tx) => {
    const current = await tx.clientIntakeLink.findUnique({ where: { id: link.id } });
    if (!current) {
      return { ok: false as const, reason: "incomplete" as const };
    }
    if (current.caseId) {
      return { ok: true as const, link: current, provisioned: false };
    }

    const newCase = await tx.case.create({
      data: {
        organizationId: link.organizationId,
        title,
        jurisdiction: "unspecified",
        partyRole: link.partyRole,
        guidedSmallClaims: false,
        status: "SETUP",
        collaborators: {
          create: {
            userId: link.createdByUserId,
            email: link.createdByEmail,
            permission: "edit",
          },
        },
      },
      select: { id: true },
    });

    const claimed = await tx.clientIntakeLink.updateMany({
      where: { id: link.id, caseId: null },
      data: {
        caseId: newCase.id,
        uploadMatterProvisionedAt: now,
        lastAccessedAt: now,
      },
    });

    if (claimed.count === 0) {
      await tx.case.delete({ where: { id: newCase.id } }).catch(() => {});
      const winner = await tx.clientIntakeLink.findUnique({ where: { id: link.id } });
      if (!winner?.caseId) {
        return { ok: false as const, reason: "incomplete" as const };
      }
      return { ok: true as const, link: winner, provisioned: false };
    }

    const updated = await tx.clientIntakeLink.findUnique({ where: { id: link.id } });
    if (!updated) {
      return { ok: false as const, reason: "incomplete" as const };
    }
    return { ok: true as const, link: updated, provisioned: true };
  });

  if (!ensured.ok) {
    return ensured;
  }

  if (ensured.provisioned && ensured.link.caseId) {
    await seedIntakeSessionFromLink(link, ensured.link.caseId);
  }

  return { ok: true, link: ensured.link };
}
