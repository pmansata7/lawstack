import type { PartyRole } from "@prisma/client";

const VERSUS_SEGMENT = String.raw`v(?:s\.?|ersus)?\.?`;

const FULL_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s+(.+)$`, "i");
const DEFENDANT_ONLY_CAPTION_RE = new RegExp(`^\\s*${VERSUS_SEGMENT}\\s+(.+)$`, "i");
const PLAINTIFF_ONLY_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s*$`, "i");
const SPLIT_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s*(.*)$`, "i");

export type CaseCaptionInput = {
  title?: string | null;
  plaintiff?: string | null;
  defendant?: string | null;
  opposingParty?: string | null;
  clientName?: string | null;
  partyRole?: PartyRole | null;
};

export function resolveCaseIntakeCaption(input: CaseCaptionInput): {
  title: string;
  plaintiff: string;
  defendant: string;
  opposingParty: string;
} {
  let plaintiff = input.plaintiff?.trim() ?? "";
  let defendant = input.defendant?.trim() ?? "";
  const opposingPartyInput = input.opposingParty?.trim() ?? "";
  if (!defendant && opposingPartyInput) {
    defendant = opposingPartyInput;
  }

  const title = input.title?.trim() ?? "";
  if (title) {
    const fullMatch = title.match(FULL_CAPTION_RE);
    if (fullMatch) {
      const left = fullMatch[1].trim();
      const right = fullMatch[2].trim();
      if (left && !plaintiff) plaintiff = left;
      if (right && !defendant) defendant = right;
    } else {
      const split = title.match(SPLIT_CAPTION_RE);
      if (split) {
        const left = split[1].trim();
        const right = split[2].trim();
        if (left && !plaintiff) plaintiff = left;
        if (right && !defendant) defendant = right;
      } else {
        const defendantOnly = title.match(DEFENDANT_ONLY_CAPTION_RE);
        if (defendantOnly?.[1]?.trim() && !defendant) {
          defendant = defendantOnly[1].trim();
        }
      }
    }
  }

  const clientName = input.clientName?.trim() ?? "";
  if (!plaintiff && input.partyRole === "PLAINTIFF" && clientName) {
    plaintiff = clientName;
  }
  if (!defendant && input.partyRole === "DEFENDANT" && clientName) {
    defendant = clientName;
  }

  const opposingParty = defendant || opposingPartyInput;

  let resolvedTitle = title;
  if (plaintiff && defendant) {
    resolvedTitle = `${plaintiff} v. ${defendant}`;
  } else if (plaintiff && PLAINTIFF_ONLY_CAPTION_RE.test(title)) {
    resolvedTitle = plaintiff;
  } else if (defendant && DEFENDANT_ONLY_CAPTION_RE.test(title)) {
    resolvedTitle = defendant;
  }

  return {
    title: resolvedTitle || title || "New client intake",
    plaintiff,
    defendant,
    opposingParty,
  };
}

export function formatCaseCaptionTitle(
  caseRow: Pick<CaseCaptionInput, "title" | "plaintiff" | "defendant" | "opposingParty">,
): string {
  return resolveCaseIntakeCaption({
    title: caseRow.title,
    plaintiff: caseRow.plaintiff,
    defendant: caseRow.defendant,
    opposingParty: caseRow.opposingParty,
  }).title;
}

export function matchesCaseDeleteConfirmation(
  confirmTitle: string,
  caseRow: Pick<CaseCaptionInput, "title" | "plaintiff" | "defendant" | "opposingParty">,
): boolean {
  const normalizedConfirm = confirmTitle.trim();
  if (!normalizedConfirm) return false;
  const rawTitle = caseRow.title?.trim() ?? "";
  const formattedTitle = formatCaseCaptionTitle(caseRow).trim();
  return normalizedConfirm === formattedTitle || normalizedConfirm === rawTitle;
}