import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { prisma } from "@/lib/prisma";
import type { CaseCourtType } from "@/lib/legal/claim-templates";
import { caseListWhere } from "@/lib/cases/case-access";
import {
  MATTERS_DIRECTORY_CASES_LIMIT,
  MAX_ORG_CASES_LIST,
} from "@/lib/cases/case-list-limits";
import {
  createCaseWithClaims,
  getCreateCaseErrorMessage,
  type CreateCaseClaimInput,
} from "@/lib/cases/create-case";
import { updateWorkspaceOnboarding } from "@/lib/onboarding/workspace-onboarding";
import { logAnalyticsEvent } from "@/lib/analytics/log-event";
import type { PartyRole } from "@prisma/client";

function parseClaims(raw: unknown): CreateCaseClaimInput[] | null {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    return null;
  }
  return raw as CreateCaseClaimInput[];
}

const VALID_COURT_TYPES = new Set<string>(["STATE", "FEDERAL", "SMALL_CLAIMS"]);

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        {
          error:
            "Unauthorized. Sign in again, or finish account setup if you just confirmed your email.",
        },
        { status: 401 },
      );
    }

    const body = await req.json();
    const {
      title,
      courtType,
      jurisdiction,
      courtName,
      caseNumber,
      plaintiff,
      defendant,
      opposingParty,
      partyRole,
      guidedSmallClaims,
      claims: rawClaims,
    } = body;

    if (!title?.trim() || !jurisdiction) {
      return NextResponse.json(
        { error: "Title and jurisdiction are required" },
        { status: 400 },
      );
    }

    const claims = parseClaims(rawClaims);
    if (claims === null) {
      return NextResponse.json(
        { error: "Claims must be an array" },
        { status: 400 },
      );
    }

    if (courtType && !VALID_COURT_TYPES.has(courtType)) {
      return NextResponse.json(
        { error: "Invalid court type" },
        { status: 400 },
      );
    }

    const newCase = await createCaseWithClaims({
      organizationId: session.orgId,
      createdByUserId: session.id,
      createdByEmail: session.email,
      title,
      courtType: courtType as CaseCourtType | undefined,
      jurisdiction,
      courtName,
      caseNumber,
      plaintiff,
      defendant,
      opposingParty,
      partyRole: partyRole as PartyRole | undefined,
      guidedSmallClaims: Boolean(guidedSmallClaims),
      claims,
    });

    await logAnalyticsEvent(session.orgId, session.id, "case.created", {
      courtType,
      partyRole,
    });

    await updateWorkspaceOnboarding(session.id, session.orgId, {
      markStep: "open_matter",
    }).catch((err) => {
      console.warn("Onboarding step update skipped:", err);
    });

    return NextResponse.json({ caseId: newCase.id, case: newCase });
  } catch (error) {
    console.error("Create case error:", error);
    return NextResponse.json(
      { error: getCreateCaseErrorMessage(error) },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const where = caseListWhere(session);
    const limitParam = Number(
      new URL(req.url).searchParams.get("limit") ?? "",
    );
    const take =
      Number.isFinite(limitParam) && limitParam > 0
        ? Math.min(Math.floor(limitParam), MAX_ORG_CASES_LIST)
        : MATTERS_DIRECTORY_CASES_LIMIT;

    const [cases, totalCount] = await Promise.all([
      prisma.case.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        take,
        include: {
          _count: {
            select: { facts: true, evidence: true, drafts: true },
          },
        },
      }),
      prisma.case.count({ where }),
    ]);

    return NextResponse.json({
      cases,
      totalCount,
      truncated: totalCount > cases.length,
    });
  } catch (error) {
    console.error("Get cases error:", error);
    return NextResponse.json(
      { error: "Failed to fetch cases" },
      { status: 500 },
    );
  }
}
