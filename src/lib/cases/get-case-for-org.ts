import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  caseByIdWhere,
  type CaseAccessSession,
} from "@/lib/cases/case-access";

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
  return prisma.case.findFirst({
    where: caseByIdWhere(session, id),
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