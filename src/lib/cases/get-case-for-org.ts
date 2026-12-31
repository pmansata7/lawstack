import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  caseByIdWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";
function sessionCacheKey(session: CaseAccessSession): string {
  return [
    session.orgId,
    session.id,
    session.role,
    session.isOrgAdmin ? "1" : "0",
    session.isSuperAdmin ? "1" : "0",
  ].join(":");
}

function serializeCaseInclude(include: Prisma.CaseInclude | undefined): string {
  return include === undefined ? "" : JSON.stringify(include);
}

const fetchCaseForSession = cache(
  async (
    sessionKey: string,
    session: CaseAccessSession,
    id: string,
    includeSerialized: string,
  ) => {
    const include =
      includeSerialized === ""
        ? undefined
        : (JSON.parse(includeSerialized) as Prisma.CaseInclude);

    return prisma.case.findFirst({
      where: caseByIdWhere(session, id),
      include,
    });
  },
);

export async function getCaseForSession<
  TInclude extends Prisma.CaseInclude | undefined = undefined,
>(
  session: CaseAccessSession,
  id: string,
  include?: TInclude,
): Promise<
  | Prisma.CaseGetPayload<
      TInclude extends Prisma.CaseInclude
        ? { include: TInclude }
        : { include: undefined }
    >
  | null
> {
  const row = await fetchCaseForSession(
    sessionCacheKey(session),
    session,
    id,
    serializeCaseInclude(include),
  );

  return row as
    | Prisma.CaseGetPayload<
        TInclude extends Prisma.CaseInclude
          ? { include: TInclude }
          : { include: undefined }
      >
    | null;
}

const fetchCaseSelectForSession = cache(
  async (
    sessionKey: string,
    session: CaseAccessSession,
    id: string,
    selectSerialized: string,
  ) => {
    void sessionKey;
    const select = JSON.parse(selectSerialized) as Prisma.CaseSelect;
    return prisma.case.findFirst({
      where: caseByIdWhere(session, id),
      select,
    });
  },
);

export async function selectCaseForSession<TSelect extends Prisma.CaseSelect>(
  session: CaseAccessSession,
  id: string,
  select: TSelect,
): Promise<Prisma.CaseGetPayload<{ select: TSelect }> | null> {
  const row = await fetchCaseSelectForSession(
    sessionCacheKey(session),
    session,
    id,
    JSON.stringify(select),
  );
  return row as Prisma.CaseGetPayload<{ select: TSelect }> | null;
}

const fetchCaseShellForSession = cache(
  async (sessionKey: string, session: CaseAccessSession, id: string) => {
    void sessionKey;
    return prisma.case.findFirst({
      where: caseByIdWhere(session, id),
      select: {
        id: true,
        title: true,
        plaintiff: true,
        defendant: true,
        opposingParty: true,
        status: true,
        _count: {
          select: {
            claims: true,
            facts: true,
            evidence: true,
            analyses: true,
            drafts: true,
          },
        },
      },
    });
  },
);

export async function getCaseShellForSession(
  session: CaseAccessSession,
  id: string,
) {
  return fetchCaseShellForSession(sessionCacheKey(session), session, id);
}

/** @deprecated Use getCaseForSession so matter ACLs apply. */
export async function getCaseForOrganization<
  TInclude extends Prisma.CaseInclude | undefined = undefined,
>(
  id: string,
  organizationId: string,
  include?: TInclude,
): Promise<
  | Prisma.CaseGetPayload<
      TInclude extends Prisma.CaseInclude
        ? { include: TInclude }
        : { include: undefined }
    >
  | null
> {
  return prisma.case.findFirst({
    where: { id, organizationId },
    include,
  }) as Promise<
    | Prisma.CaseGetPayload<
        TInclude extends Prisma.CaseInclude
          ? { include: TInclude }
          : { include: undefined }
      >
    | null
  >;
}