import { Prisma, type Case, type Claim, type PartyRole } from "@prisma/client";
import type { CaseCourtType } from "@/lib/legal/claim-templates";
import {
  isPreparedStatementPoolerError,
  PGBOUNCER_DATABASE_HINT,
} from "@/lib/prisma/database-url";
import { prisma } from "@/lib/prisma";
import { resolveCaseIntakeCaption } from "@/lib/legal/case-caption";

export type CreateCaseClaimInput = {
  claimType: string;
  jurisdiction: string;
  elements: Prisma.InputJsonValue;
};

export type CreateCaseInput = {
  organizationId: string;
  createdByUserId: string;
  createdByEmail: string;
  title: string;
  courtType?: CaseCourtType;
  jurisdiction: string;
  courtName?: string | null;
  caseNumber?: string | null;
  plaintiff?: string | null;
  defendant?: string | null;
  opposingParty?: string | null;
  partyRole?: PartyRole;
  guidedSmallClaims?: boolean;
  claims?: CreateCaseClaimInput[];
};

function emptyToNull(value: string | null | undefined) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export async function createCaseWithClaims(
  input: CreateCaseInput,
): Promise<Case & { claims: Claim[] }> {
  const claimRows = input.claims ?? [];
  const caption = resolveCaseIntakeCaption({
    title: input.title,
    plaintiff: input.plaintiff,
    defendant: input.defendant,
    opposingParty: input.opposingParty,
    partyRole: input.partyRole,
  });
  const resolvedOpposingParty =
    input.partyRole === "DEFENDANT"
      ? caption.plaintiff || input.opposingParty
      : caption.defendant || input.opposingParty;
  const plaintiff = emptyToNull(caption.plaintiff || input.plaintiff);
  const defendant = emptyToNull(caption.defendant || input.defendant);
  const opposingParty = emptyToNull(
    resolvedOpposingParty || caption.opposingParty,
  );

  return prisma.case.create({
    data: {
      organizationId: input.organizationId,
      title: caption.title.trim(),
      courtType: input.courtType ?? "FEDERAL",
      jurisdiction: input.jurisdiction,
      courtName: emptyToNull(input.courtName),
      caseNumber: emptyToNull(input.caseNumber),
      plaintiff,
      defendant,
      opposingParty,
      partyRole: input.partyRole ?? "PLAINTIFF",
      guidedSmallClaims: input.guidedSmallClaims ?? false,
      status: "SETUP",
      collaborators: {
        create: {
          userId: input.createdByUserId,
          email: input.createdByEmail,
          permission: "edit",
        },
      },
      ...(claimRows.length > 0
        ? {
            claims: {
              create: claimRows.map((claim) => ({
                claimType: claim.claimType,
                jurisdiction: claim.jurisdiction,
                elements: claim.elements,
              })),
            },
          }
        : {}),
    },
    include: { claims: true },
  });
}

function errorText(error: unknown): string {
  if (error instanceof Error) {
    const parts = [error.message];
    if (error.cause instanceof Error) parts.push(error.cause.message);
    return parts.join(" ");
  }
  return String(error);
}

export function getCreateCaseErrorMessage(error: unknown): string {
  const message = errorText(error);

  if (
    message.includes('enum "CourtType"') &&
    message.includes("SMALL_CLAIMS")
  ) {
    return (
      'Small claims court is not enabled in the database yet. Run `npm run db:push` or execute supabase/migrations/20251002000000_add_small_claims_court_type.sql in the Supabase SQL editor (adds SMALL_CLAIMS to the CourtType enum).'
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2003":
        return "Your organization could not be found. Try signing out and back in, or contact support.";
      case "P2021":
        return "The database schema is out of date. Run `npx prisma db push` on the deployed database.";
      case "P2002":
        return "A case with these details already exists.";
      default:
        break;
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return "Invalid case data. Check court type, jurisdiction, and claims.";
  }

  if (error instanceof Error && error.message) {
    if (error.message.includes("row-level security")) {
      return "Database security policy blocked case creation. Verify DATABASE_URL uses the Supabase Postgres role.";
    }
    if (isPreparedStatementPoolerError(error)) {
      return PGBOUNCER_DATABASE_HINT;
    }
    return error.message;
  }

  return "Failed to create case";
}
