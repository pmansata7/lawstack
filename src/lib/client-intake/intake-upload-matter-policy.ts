import type { Prisma } from "@prisma/client";

type LinkUploadVisibility = {
  status: string;
  uploadMatterProvisionedAt?: Date | string | null;
};

/** Matters auto-created mid-intake stay hidden from firm matter lists until submission. */
export function isHiddenClientIntakeUploadMatter(link: LinkUploadVisibility | null): boolean {
  if (!link?.uploadMatterProvisionedAt) return false;
  return link.status !== "COMPLETED";
}

export function hiddenClientIntakeUploadMatterCaseWhere(): Prisma.CaseWhereInput {
  return {
    NOT: {
      clientIntakeLinks: {
        some: {
          uploadMatterProvisionedAt: { not: null },
          status: { not: "COMPLETED" },
        },
      },
    },
  };
}