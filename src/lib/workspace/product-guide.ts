export type WorkflowStageId =
  | "setup"
  | "facts"
  | "analysis"
  | "draft"
  | "review";

export interface WorkflowStage {
  id: WorkflowStageId;
  number: string;
  title: string;
  shortTitle: string;
  railSummary: string;
  description: string;
  inputs: string;
  outputs: string;
  ctaLabel: string;
}

export interface ProductCapability {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}

export interface WorkspaceCaseSummary {
  id: string;
  title: string;
  status: string;
  courtType: string;
  jurisdiction: string;
  updatedAt: string;
  counts: {
    facts: number;
    evidence: number;
    analyses: number;
    drafts: number;
  };
}

export const WORKFLOW_STAGES: readonly WorkflowStage[] = [
  {
    id: "setup",
    number: "01",
    title: "Open the matter",
    shortTitle: "Case Setup",
    railSummary: "Caption, court, jurisdiction, and claim element templates.",
    description:
      "Start with a plain-English client narrative or structured form. Lawstack selects the court track (Federal, State, or Small Claims), captures parties, and loads pre-built legal element checklists for each cause of action.",
    inputs: "Client narrative, court type, jurisdiction, parties",
    outputs: "Structured caption, claims list, and element checklist",
    ctaLabel: "Start a matter",
  },
  {
    id: "facts",
    number: "02",
    title: "Build the record",
    shortTitle: "Facts & Evidence",
    railSummary: "Timeline, uploads, witnesses, damages, and transcripts.",
    description:
      "Assemble every factual allegation alongside supporting exhibits, witness statements, itemized damages, meeting transcripts, and adaptive follow-up Q&A—all linked inside one docket file.",
    inputs: "Documents, transcripts, dates, witnesses, damages",
    outputs: "Indexed fact matrix tied to exhibits and claim elements",
    ctaLabel: "Open facts record",
  },
  {
    id: "analysis",
    number: "03",
    title: "Stress-test the theory",
    shortTitle: "Legal Analysis",
    railSummary: "Element mapping, 12(b)(6) risk, and procedural rule packs.",
    description:
      "Map recorded facts to every required legal element, spot Iqbal/Twombly plausibility gaps before opposing counsel does, evaluate claim strength, and verify local procedural rules.",
    inputs: "Case facts, evidence, claims, jurisdiction rules",
    outputs: "Element coverage audit, dismissal risk, and rule checklist",
    ctaLabel: "Review analysis",
  },
  {
    id: "draft",
    number: "04",
    title: "Draft the pleading",
    shortTitle: "Pleading Draft",
    railSummary: "Court-ready complaint or answer grounded in your record.",
    description:
      "Generate a structured complaint or answer—with caption, jurisdiction, factual allegations, causes of action, and prayer for relief—using your verified facts and approved firm templates.",
    inputs: "Verified facts, legal analysis, firm boilerplate",
    outputs: "Sectioned pleading draft traceable to the record",
    ctaLabel: "Open drafting",
  },
  {
    id: "review",
    number: "05",
    title: "Review and export",
    shortTitle: "Review & File",
    railSummary: "Inline comments, readiness checks, and PDF/DOCX export.",
    description:
      "Collaborate with attorneys and paralegals on inline comment threads, resolve open items, verify filing readiness, and export clean PDF, DOCX, or TXT files.",
    inputs: "Draft revisions, team comments, filing checklist",
    outputs: "Export-ready PDF, DOCX, or TXT court filing",
    ctaLabel: "Go to review",
  },
] as const;

export const PRODUCT_CAPABILITIES: readonly ProductCapability[] = [
  {
    id: "narrative-intake",
    eyebrow: "AI intake",
    title: "Narrative-to-docket setup",
    description:
      "Paste a dispute summary and Lawstack proposes the caption, court track, parties, and matching claim templates.",
    href: "/dashboard/cases/new",
    linkLabel: "Try AI intake",
  },
  {
    id: "client-intake",
    eyebrow: "Organization · Client intake",
    title: "Guided client intake links",
    description:
      "Share a firm intake URL or one-off matter link so prospective clients complete guided web or voice intake before attorney review.",
    href: "/dashboard/intake",
    linkLabel: "Open client intake",
  },
  {
    id: "firm-templates",
    eyebrow: "Organization · Standards",
    title: "Firm captions & boilerplate",
    description:
      "Store approved pleading captions, section structures, and house boilerplate shared across every draft in your organization.",
    href: "/settings/templates",
    linkLabel: "Manage templates",
  },
  {
    id: "integrations",
    eyebrow: "Your account · Connectors",
    title: "Personal transcripts & exports",
    description:
      "Connect your personal Granola API key to import your meeting notes into matters, and preview Clio or MyCase payloads from Review & File.",
    href: "/settings/integrations",
    linkLabel: "Manage integrations",
  },
] as const;

export function isExampleMatterTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return /\(example\)\s*$/i.test(title.trim());
}

/**
 * Picks the primary/latest matter to resume, preferring real matters over any
 * leftover legacy "(Example)" sample matter when real matters exist.
 */
export function pickPrimaryCase<T extends { title: string }>(
  cases: readonly T[],
): T | null {
  if (cases.length === 0) return null;
  return cases.find((item) => !isExampleMatterTitle(item.title)) ?? cases[0];
}

export function formatOrgTypeLabel(orgType: string): string {
  switch (orgType) {
    case "LAW_FIRM":
      return "Law Firm";
    case "IN_HOUSE":
      return "In-House Legal";
    case "COURT":
      return "Court";
    default:
      return "Workspace";
  }
}

export function formatRoleLabel(role: string): string {
  switch (role) {
    case "OWNER":
      return "Owner";
    case "ADMIN":
      return "Admin";
    case "ATTORNEY":
      return "Attorney";
    case "PARALEGAL":
      return "Paralegal";
    case "VIEWER":
      return "Viewer";
    default:
      return role;
  }
}

export function getOrgOrientationCopy(orgType: string): {
  eyebrow: string;
  headlineEmpty: string;
  headlineActive: string;
  description: string;
  railBlurb: string;
} {
  if (orgType === "COURT") {
    return {
      eyebrow: "Court workspace",
      headlineEmpty: "Structured filings, from intake to clerk review.",
      headlineActive: "Your court workspace, ready to review.",
      description:
        "Guide litigants and staff through jurisdiction checks, element checklists, and complete small claims or civil records—so fewer filings arrive incomplete.",
      railBlurb:
        "Lawstack organizes litigant facts, required elements, and court rules into one consistent record before filing.",
    };
  }

  if (orgType === "IN_HOUSE") {
    return {
      eyebrow: "In-house litigation desk",
      headlineEmpty: "Build the factual record before calling outside counsel.",
      headlineActive: "Your dispute docket, ready to move.",
      description:
        "Turn internal incidents, contracts, and witness notes into an element-mapped case file with early dismissal-risk checks and exportable draft pleadings.",
      railBlurb:
        "Lawstack keeps internal facts, exhibits, legal risk analysis, and draft pleadings in one audit-ready thread.",
    };
  }

  return {
    eyebrow: "Litigation workspace",
    headlineEmpty: "Facts first. Pleadings that hold up.",
    headlineActive: "Your litigation docket, ready to draft.",
    description:
      "Lawstack ties client narratives, exhibits, legal elements, and procedural rules in one continuous thread—so every complaint reads like the record, not a blank template.",
    railBlurb:
      "Lawstack turns raw client facts and exhibits into element-checked, court-ready pleadings across five structured stops.",
  };
}

export function getCaseResumeSegment(status: string): WorkflowStageId {
  switch (status) {
    case "SETUP":
      return "setup";
    case "FACTS":
      return "facts";
    case "ANALYSIS":
      return "analysis";
    case "DRAFTING":
      return "draft";
    case "REVIEW":
    case "FILED":
      return "review";
    default:
      return "setup";
  }
}

export function getCaseResumeHref(caseId: string, status: string): string {
  return `/cases/${caseId}/${getCaseResumeSegment(status)}`;
}

export function getStageHref(
  stageId: WorkflowStageId,
  latestCaseId?: string | null,
): string {
  if (!latestCaseId) {
    return "/dashboard/cases/new";
  }
  return `/cases/${latestCaseId}/${stageId}`;
}

export function formatCaseStatusLabel(status: string): string {
  switch (status) {
    case "SETUP":
      return "Setting Up";
    case "FACTS":
      return "Organizing Facts";
    case "ANALYSIS":
      return "Legal Analysis";
    case "DRAFTING":
      return "Drafting";
    case "REVIEW":
      return "In Review";
    case "FILED":
      return "Filed";
    default:
      return status;
  }
}

export function formatCourtTypeLabel(courtType: string): string {
  switch (courtType) {
    case "FEDERAL":
      return "Federal Court";
    case "SMALL_CLAIMS":
      return "Small Claims";
    case "STATE":
      return "State Court";
    default:
      return courtType;
  }
}

export function aggregateWorkspaceMetrics(cases: WorkspaceCaseSummary[]): {
  caseCount: number;
  factCount: number;
  evidenceCount: number;
  analysisCount: number;
  draftCount: number;
} {
  return cases.reduce(
    (acc, item) => ({
      caseCount: acc.caseCount + 1,
      factCount: acc.factCount + item.counts.facts,
      evidenceCount: acc.evidenceCount + item.counts.evidence,
      analysisCount: acc.analysisCount + item.counts.analyses,
      draftCount: acc.draftCount + item.counts.drafts,
    }),
    {
      caseCount: 0,
      factCount: 0,
      evidenceCount: 0,
      analysisCount: 0,
      draftCount: 0,
    },
  );
}
