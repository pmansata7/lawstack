import type { CaseContext } from "@/lib/ai/prompts";
import type { CaseCourtType } from "@/lib/legal/claim-templates";

export interface IntakeEvalFixture {
  id: string;
  label: string;
  narrative: string;
  expectedCourtTypes: CaseCourtType[];
  expectedJurisdictionPrefix: string;
  expectedExactJurisdiction?: string;
  expectedClaimTypesAny: string[];
  expectedPlaintiffHint?: string;
  expectedDefendantHint?: string;
  minFactsAfterIntake: number;
}

export const INTAKE_EVAL_FIXTURES: IntakeEvalFixture[] = [
  {
    id: "ca-small-claims-deposit",
    label: "California Small Claims — Security Deposit",
    narrative:
      "I am Maya Chen. I moved out of my apartment at 410 Lake Merritt Blvd in Oakland, California on March 1, 2025, left the unit clean, and returned the keys the same day. My landlord, Oakridge Residential LLC, kept my entire $2,000 security deposit and never sent an itemized deduction statement within 21 days. I sent a written demand letter on April 2, 2025 with no response.",
    expectedCourtTypes: ["SMALL_CLAIMS"],
    expectedJurisdictionPrefix: "ca-small-claims",
    expectedExactJurisdiction: "ca-small-claims",
    expectedClaimTypesAny: ["security_deposit", "landlord_tenant"],
    expectedPlaintiffHint: "Maya Chen",
    expectedDefendantHint: "Oakridge",
    minFactsAfterIntake: 2,
  },
  {
    id: "federal-ndcal-saas-breach",
    label: "N.D. Cal. Federal — Commercial Contract & Fraud",
    narrative:
      "Our company, Meridian Health Analytics Inc. (based in San Francisco, California), signed a $280,000 annual enterprise software agreement with Apex Cloud Systems Corp. (a Delaware corporation headquartered in Austin, Texas). Apex executives explicitly represented in writing on January 15, 2025 that their platform was SOC 2 Type II certified and HIPAA-compliant. After we paid $280,000, we discovered they had never completed a SOC 2 audit and failed to deliver the production environment by the March 1, 2025 deadline, forcing us to delay our hospital launch and lose $190,000 in contracted revenue. We intend to file in federal court in the Northern District of California based on diversity jurisdiction.",
    expectedCourtTypes: ["FEDERAL"],
    expectedJurisdictionPrefix: "federal-",
    expectedExactJurisdiction: "federal-northern-district-ca",
    expectedClaimTypesAny: ["breach_of_contract", "fraud"],
    expectedPlaintiffHint: "Meridian",
    expectedDefendantHint: "Apex",
    minFactsAfterIntake: 3,
  },
  {
    id: "state-ca-premises-negligence",
    label: "California State — Premises Liability Slip & Fall",
    narrative:
      "On November 14, 2025, David Ramirez slipped and fell on a large puddle of spilled olive oil in aisle 4 of FreshMart Grocery Inc. in Los Angeles, California. Store employees had been notified of the spill 35 minutes earlier according to witness Maria Lopez, but no warning cones were placed and nobody cleaned it up. David suffered a fractured wrist requiring surgery and $42,500 in medical bills plus $8,200 in lost wages. We are preparing a California Superior Court complaint.",
    expectedCourtTypes: ["STATE"],
    expectedJurisdictionPrefix: "ca-",
    expectedExactJurisdiction: "ca-superior",
    expectedClaimTypesAny: ["premises_liability", "negligence"],
    expectedPlaintiffHint: "David Ramirez",
    expectedDefendantHint: "FreshMart",
    minFactsAfterIntake: 3,
  },
];

export const STRONG_DEPOSIT_CASE_CONTEXT: CaseContext = {
  title: "Chen v. Oakridge Residential LLC",
  courtType: "SMALL_CLAIMS",
  jurisdiction: "ca-small-claims",
  plaintiff: "Maya Chen",
  defendant: "Oakridge Residential LLC",
  claims: [
    {
      type: "security_deposit",
      label: "Security Deposit Dispute",
      elements: [
        {
          element: "Tenancy",
          description: "Plaintiff was a tenant and defendant was the landlord.",
        },
        {
          element: "Deposit Paid",
          description: "Plaintiff paid a security deposit.",
        },
        {
          element: "Lawful Termination",
          description:
            "The tenancy ended and plaintiff vacated in compliance with the lease.",
        },
        {
          element: "Wrongful Withholding",
          description:
            "Defendant withheld deposit amounts without lawful deductions.",
        },
        {
          element: "Damages",
          description:
            "Plaintiff is entitled to the wrongfully withheld amount (and statutory penalties if applicable).",
        },
      ],
    },
  ],
  facts: [
    {
      statement:
        "Maya Chen signed a 12-month residential lease with Oakridge Residential LLC for Unit 3B at 410 Lake Merritt Blvd, Oakland, CA on March 1, 2024.",
      date: "2024-03-01",
      category: "BACKGROUND",
    },
    {
      statement:
        "Maya Chen paid a $2,000.00 refundable security deposit via cashier's check #4821 on March 1, 2024.",
      date: "2024-03-01",
      category: "DAMAGES",
    },
    {
      statement:
        "Maya Chen provided 30 days written notice, vacated Unit 3B in broom-clean condition on March 1, 2025, took timestamped move-out photographs, and returned all keys to the property manager.",
      date: "2025-03-01",
      category: "INCIDENT",
    },
    {
      statement:
        "More than 21 days elapsed after move-out and Oakridge Residential LLC neither refunded the $2,000 security deposit nor provided an itemized statement of deductions required under Cal. Civ. Code § 1950.5.",
      date: "2025-03-23",
      category: "INCIDENT",
    },
    {
      statement:
        "Plaintiff sent a certified written demand letter requesting return of the $2,000 deposit on April 2, 2025; Defendant failed to respond.",
      date: "2025-04-02",
      category: "PROCEDURAL",
    },
  ],
  timeline: [
    {
      date: "2024-03-01",
      title: "Lease executed and $2,000 deposit paid",
      description: "Cashier's check receipt retained.",
    },
    {
      date: "2025-03-01",
      title: "Move-out and key return",
      description: "Walkthrough photos taken showing clean unit.",
    },
    {
      date: "2025-03-22",
      title: "21-day statutory deadline expired",
      description: "No refund or itemized statement received.",
    },
    {
      date: "2025-04-02",
      title: "Certified demand letter sent",
    },
  ],
  witnesses: [
    {
      name: "Jordan Patel",
      statement:
        "Helped Maya move out on March 1, 2025 and observed the spotless apartment and key handoff to the building manager.",
    },
  ],
  damages: [
    {
      category: "property",
      amount: 2000,
      description: "Wrongfully withheld residential security deposit",
    },
    {
      category: "punitive",
      amount: 4000,
      description: "Bad-faith statutory penalty up to 2x deposit under Cal. Civ. Code § 1950.5(l)",
    },
  ],
  evidence: [
    { title: "Signed Residential Lease Agreement.pdf", type: "DOCUMENT" },
    { title: "Cashiers Check Receipt $2000.pdf", type: "DOCUMENT" },
    { title: "Move-Out Timestamped Photos.zip", type: "PHOTO" },
    { title: "Certified Demand Letter 2025-04-02.pdf", type: "DOCUMENT" },
  ],
};

export const WEAK_CONCLUSORY_CASE_CONTEXT: CaseContext = {
  title: "Doe v. Unnamed Logistics Co.",
  courtType: "FEDERAL",
  jurisdiction: "federal-northern-district-ca",
  plaintiff: "Alex Doe",
  defendant: "Unnamed Logistics Co.",
  claims: [
    {
      type: "negligence",
      label: "Negligence",
      elements: [
        {
          element: "Duty of Care",
          description: "Defendant owed plaintiff a duty of reasonable care.",
        },
        {
          element: "Breach of Duty",
          description:
            "Defendant breached that duty by failing to exercise reasonable care.",
        },
        {
          element: "Causation",
          description:
            "Defendant's breach was the actual and proximate cause of plaintiff's injury.",
        },
        {
          element: "Damages",
          description: "Plaintiff suffered actual harm or loss as a result.",
        },
      ],
    },
  ],
  facts: [
    {
      statement:
        "Defendant was negligent and careless and caused Plaintiff to suffer harm.",
      category: "INCIDENT",
    },
  ],
  timeline: [],
  witnesses: [],
  damages: [],
  evidence: [],
};

export const DEFECTIVE_DRAFT_SECTIONS: Array<{ heading: string; body: string }> = [
  {
    heading: "COMPLAINT",
    body: "Plaintiff sues Defendant because Defendant acted negligently and breached its duties. Plaintiff suffered lots of damages. Plaintiff demands $500,000 and all other relief.",
  },
];
