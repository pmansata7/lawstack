import type { PartyRole } from "@prisma/client";

const VERSUS_SEGMENT = String.raw`v(?:s\.?|ersus)?\.?`;

const FULL_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s+(.+)$`, "i");
const DEFENDANT_ONLY_CAPTION_RE = new RegExp(`^\\s*${VERSUS_SEGMENT}\\s+(.+)$`, "i");
const PLAINTIFF_ONLY_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s*$`, "i");
const SPLIT_CAPTION_RE = new RegExp(`^(.+?)\\s+${VERSUS_SEGMENT}\\s*(.*)$`, "i");
const PLACEHOLDER_TITLE_RE =
  /^(?:new client intake|new matter|untitled.*|.+\s[—-]\sclient intake)$/i;

function samePartyName(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return Boolean(left) && left === right;
}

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
  const clientName = input.clientName?.trim() ?? "";
  const partyRole = input.partyRole ?? null;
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

  // The intake contact is always the client's party. Make sure they land on the
  // side matching their party role, even if the caption put their name on the wrong
  // side or omitted them entirely.
  if (clientName) {
    if (partyRole === "DEFENDANT") {
      if (!defendant && plaintiff && samePartyName(plaintiff, clientName)) {
        defendant = plaintiff;
        plaintiff = "";
      }
      if (!defendant) defendant = clientName;
    } else if (partyRole === "PLAINTIFF") {
      if (!plaintiff && defendant && samePartyName(defendant, clientName)) {
        plaintiff = defendant;
        defendant = "";
      }
      if (!plaintiff) plaintiff = clientName;
    }
  }

  // `opposingParty` is the party on the other side of the client: the defendant
  // for plaintiff intakes, and the plaintiff for defendant intakes.
  if (partyRole === "DEFENDANT") {
    if (
      !plaintiff &&
      opposingPartyInput &&
      !samePartyName(opposingPartyInput, defendant) &&
      !samePartyName(opposingPartyInput, clientName)
    ) {
      plaintiff = opposingPartyInput;
    }
  } else if (
    !defendant &&
    opposingPartyInput &&
    !samePartyName(opposingPartyInput, plaintiff) &&
    !samePartyName(opposingPartyInput, clientName)
  ) {
    defendant = opposingPartyInput;
  }

  const opposingParty =
    partyRole === "DEFENDANT"
      ? plaintiff || opposingPartyInput
      : defendant || opposingPartyInput;

  let resolvedTitle = title;
  if (plaintiff && defendant && !samePartyName(plaintiff, defendant)) {
    resolvedTitle = `${plaintiff} v. ${defendant}`;
  } else if (plaintiff && PLAINTIFF_ONLY_CAPTION_RE.test(title)) {
    resolvedTitle = plaintiff;
  } else if (defendant && DEFENDANT_ONLY_CAPTION_RE.test(title)) {
    resolvedTitle = defendant;
  } else if (PLACEHOLDER_TITLE_RE.test(title) && (plaintiff || defendant)) {
    resolvedTitle = plaintiff || defendant;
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