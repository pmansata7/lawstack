import type { ClientIntakeLink } from "@prisma/client";
import {
  normalizeCaseIntake,
  normalizeFactsIntake,
} from "@/lib/ai/intake-schemas";
import { parseCompletionJson } from "@/lib/ai/parse-completion-json";
import {
  buildCaseIntakeSystemPrompt,
  buildCaseIntakeUserPrompt,
  buildFactsIntakeSystemPrompt,
  buildFactsIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
import {
  buildAnalysisSystemPrompt,
  buildAnalysisUserPrompt,
  buildCaseChatSystemPrompt,
  buildCaseContext,
  buildDraftingSystemPrompt,
  buildDraftingUserPrompt,
} from "@/lib/ai/prompts";
import {
  buildAnswerSystemPrompt,
  buildAnswerUserPrompt,
  buildMotionSystemPrompt,
  buildMotionUserPrompt,
  draftTypeFromRequest,
} from "@/lib/ai/draft-document-prompts";
import {
  buildDraftReviewSystemPrompt,
  buildDraftReviewUserPrompt,
} from "@/lib/ai/draft-review-prompts";
import {
  buildAdaptiveAnswerMergePrompt,
  buildAdaptiveIntakeSystemPrompt,
  buildAdaptiveIntakeUserPrompt,
} from "@/lib/ai/adaptive-intake-prompts";
import {
  CLAIM_TEMPLATES,
  getClaimTemplatesForCourtType,
  isSmallClaimsJurisdiction,
  resolveCourtType,
} from "@/lib/legal/claim-templates";
import {
  getDefendantIntakeQuestions,
  getIntakeQuestionsForClaims,
} from "@/lib/legal/intake-requirements";
import {
  getProceduralRulePack,
  mergeProceduralChecklist,
} from "@/lib/legal/procedural-rule-packs";
import { buildClaimsFromPrefill } from "@/lib/client-intake/build-claims";
import {
  normalizeIntakeSlug,
  validateIntakeSlug,
} from "@/lib/client-intake/intake-slug";
import { clientIntakeLinkError } from "@/lib/client-intake/validate-link";
import { computeCaseWorkflowProgress } from "@/lib/cases/case-workflow-progress";
import {
  DEFECTIVE_DRAFT_SECTIONS,
  INTAKE_EVAL_FIXTURES,
  STRONG_DEPOSIT_CASE_CONTEXT,
} from "@/lib/evals/datasets";
import { computeAssertionScore } from "@/lib/evals/scoring";
import type { EvalAssertion, EvalCaseOutcome } from "@/lib/evals/types";

export interface EvalSuiteDefinition {
  id: string;
  name: string;
  description: string;
  category: "deterministic" | "live_ai";
  tags: string[];
  cases: EvalCaseDef[];
}

export interface EvalCaseDef {
  id: string;
  name: string;
  description: string;
  tags: string[];
  execute: () => Promise<{
    assertions: EvalAssertion[];
    input?: Record<string, unknown>;
    output?: Record<string, unknown>;
  }>;
}

function makeAssertion(
  name: string,
  pass: boolean,
  opts?: { weight?: number; expected?: string; actual?: string; detail?: string },
): EvalAssertion {
  return {
    name,
    pass,
    weight: opts?.weight ?? 1,
    ...(opts?.expected !== undefined ? { expected: opts.expected } : {}),
    ...(opts?.actual !== undefined ? { actual: opts.actual } : {}),
    ...(opts?.detail !== undefined ? { detail: opts.detail } : {}),
  };
}

function makeMockIntakeLink(
  overrides: Partial<ClientIntakeLink>,
): ClientIntakeLink {
  const now = new Date();
  return {
    id: "eval_link_1",
    organizationId: "eval_org_1",
    caseId: null,
    token: "eval_token_123",
    kind: "CLIENT",
    label: "Eval link",
    clientName: null,
    clientEmail: null,
    clientPhone: null,
    partyRole: "PLAINTIFF",
    expiresAt: null,
    revokedAt: null,
    completedAt: null,
    status: "PENDING",
    source: "LAWYER",
    createdByUserId: "eval_user_1",
    createdByEmail: "eval@lawstack.app",
    prefill: null,
    intakeMessages: [],
    intakePendingQuestions: null,
    intakeCoverage: null,
    intakePhase: "active",
    accumulatedIntake: null,
    evidenceNeeds: null,
    lastAccessedAt: null,
    publicLinkEmailSentAt: null,
    expiryWarningSentAt: null,
    accessStartedAt: null,
    accessKey: null,
    accessCodeHash: null,
    accessCodeExpiresAt: null,
    accessCodeSentAt: null,
    accessCodeAttempts: 0,
    voicePin: null,
    uploadMatterProvisionedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export const DETERMINISTIC_EVAL_SUITES: EvalSuiteDefinition[] = [
  // ─── Suite 1: Intake Schema & Prompt Integrity ──────────────────────
  {
    id: "intake-normalization",
    name: "Intake Schema & Prompt Integrity",
    description:
      "Verifies case & facts intake JSON parsing, schema sanitization against hallucinated codes, and prompt grounding.",
    category: "deterministic",
    tags: ["intake", "schemas", "sanitization"],
    cases: [
      {
        id: "case-intake-small-claims-normalization",
        name: "Small claims deposit intake normalization",
        description:
          "Preserves valid small claims title, jurisdiction, parties, and claim codes from structured intake output.",
        tags: ["small-claims", "intake"],
        async execute() {
          const fixture = INTAKE_EVAL_FIXTURES[0];
          const raw = {
            title: "Chen v. Oakridge Residential LLC",
            courtType: "SMALL_CLAIMS",
            jurisdiction: "ca-small-claims",
            courtName: "Alameda County Small Claims Court",
            caseNumber: "",
            plaintiff: "Maya Chen",
            defendant: "Oakridge Residential LLC",
            opposingParty: "",
            claimTypes: ["security_deposit"],
            notes: "Within CA small claims limit.",
          };
          const normalized = normalizeCaseIntake(raw);

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Canonical caption from party fields",
              normalized.title === "Maya Chen v. Oakridge Residential LLC",
              {
                expected: "Maya Chen v. Oakridge Residential LLC",
                actual: normalized.title,
              },
            ),
            makeAssertion(
              "Court type preserved as SMALL_CLAIMS",
              normalized.courtType === "SMALL_CLAIMS",
              { expected: "SMALL_CLAIMS", actual: normalized.courtType },
            ),
            makeAssertion(
              "Valid jurisdiction preserved",
              normalized.jurisdiction === "ca-small-claims",
              { expected: "ca-small-claims", actual: normalized.jurisdiction },
            ),
            makeAssertion(
              "security_deposit claim retained",
              normalized.claimTypes.includes("security_deposit"),
              {
                expected: "['security_deposit']",
                actual: JSON.stringify(normalized.claimTypes),
              },
            ),
            makeAssertion(
              "opposingParty defaults to defendant when blank",
              normalized.opposingParty === "Oakridge Residential LLC",
              {
                expected: "Oakridge Residential LLC",
                actual: normalized.opposingParty,
              },
            ),
          ];

          return {
            assertions,
            input: { fixtureId: fixture.id, raw },
            output: { normalized },
          };
        },
      },
      {
        id: "case-intake-adversarial-sanitization",
        name: "Adversarial LLM payload sanitization & fence stripping",
        description:
          "Strips markdown fences, drops hallucinated claim types and invalid jurisdiction codes, and falls back to STATE court.",
        tags: ["robustness", "parsing"],
        async execute() {
          const fencedPayload = [
            "```json",
            JSON.stringify({
              title: "  Acme v. Beta  ",
              courtType: "SUPREME_GALACTIC_COURT",
              jurisdiction: "mars-superior-court",
              plaintiff: "Acme Corp",
              defendant: "Beta LLC",
              claimTypes: ["breach_of_contract", "hallucinated_claim_xyz", 42],
              notes: "noisy payload",
            }),
            "```",
          ].join("\n");

          const parsed = parseCompletionJson<unknown>(fencedPayload);
          const normalized = normalizeCaseIntake(parsed);

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Markdown code fences parsed cleanly",
              typeof parsed === "object" && parsed !== null,
            ),
            makeAssertion(
              "Canonical caption from trimmed party fields",
              normalized.title === "Acme Corp v. Beta LLC",
              { expected: "Acme Corp v. Beta LLC", actual: normalized.title },
            ),
            makeAssertion(
              "Unknown courtType defaults to STATE",
              normalized.courtType === "STATE",
              { expected: "STATE", actual: normalized.courtType },
            ),
            makeAssertion(
              "Invalid jurisdiction cleared to empty string",
              normalized.jurisdiction === "",
              { expected: '""', actual: JSON.stringify(normalized.jurisdiction) },
            ),
            makeAssertion(
              "Hallucinated claim types filtered out while keeping valid ones",
              normalized.claimTypes.length === 1 &&
                normalized.claimTypes[0] === "breach_of_contract",
              {
                expected: '["breach_of_contract"]',
                actual: JSON.stringify(normalized.claimTypes),
              },
            ),
          ];

          return {
            assertions,
            input: { rawLength: fencedPayload.length },
            output: { normalized },
          };
        },
      },
      {
        id: "case-intake-caption-dangling-versus",
        name: "Client intake caption drops dangling versus without defendant",
        description:
          "When the model returns a plaintiff-only caption ending in v., normalizeCaseIntake uses the plaintiff name without a trailing versus.",
        tags: ["intake", "caption"],
        async execute() {
          const normalized = normalizeCaseIntake({
            title: "Promo Slowmo v.",
            courtType: "STATE",
            jurisdiction: "unspecified",
            plaintiff: "",
            defendant: "",
            claimTypes: [],
          });

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "No dangling versus in title",
              normalized.title === "Promo Slowmo",
              { expected: "Promo Slowmo", actual: normalized.title },
            ),
            makeAssertion(
              "Plaintiff parsed from broken title",
              normalized.plaintiff === "Promo Slowmo",
              { expected: "Promo Slowmo", actual: normalized.plaintiff },
            ),
          ];

          return {
            assertions,
            input: { title: "Promo Slowmo v." },
            output: { normalized },
          };
        },
      },
      {
        id: "case-intake-caption-client-party",
        name: "Client intake caption fills missing plaintiff from contact",
        description:
          "When the model returns a defendant-only caption, normalizeCaseIntake uses the client name for plaintiff matters.",
        tags: ["intake", "caption"],
        async execute() {
          const normalized = normalizeCaseIntake(
            {
              title: "v. Samsung Electronics",
              courtType: "STATE",
              jurisdiction: "unspecified",
              plaintiff: "",
              defendant: "Samsung Electronics",
              claimTypes: [],
            },
            { clientName: "Jamie Rivera", partyRole: "PLAINTIFF" },
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Full caption title",
              normalized.title === "Jamie Rivera v. Samsung Electronics",
              {
                expected: "Jamie Rivera v. Samsung Electronics",
                actual: normalized.title,
              },
            ),
            makeAssertion(
              "Plaintiff from client contact",
              normalized.plaintiff === "Jamie Rivera",
              { expected: "Jamie Rivera", actual: normalized.plaintiff },
            ),
          ];

          return {
            assertions,
            input: { title: "v. Samsung Electronics", clientName: "Jamie Rivera" },
            output: { normalized },
          };
        },
      },
      {
        id: "case-intake-caption-defendant-party",
        name: "Client intake caption fills missing plaintiff from opposing party for defendants",
        description:
          "When the client is the defendant and the caption only names them, normalizeCaseIntake puts the opposing party on the plaintiff side and builds the full caption.",
        tags: ["intake", "caption"],
        async execute() {
          const normalized = normalizeCaseIntake(
            {
              title: "v. Jamie Rivera",
              courtType: "STATE",
              jurisdiction: "unspecified",
              plaintiff: "",
              defendant: "",
              opposingParty: "Samsung Electronics",
              claimTypes: [],
            },
            { clientName: "Jamie Rivera", partyRole: "DEFENDANT" },
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Full caption title",
              normalized.title === "Samsung Electronics v. Jamie Rivera",
              {
                expected: "Samsung Electronics v. Jamie Rivera",
                actual: normalized.title,
              },
            ),
            makeAssertion(
              "Opposing party fills plaintiff",
              normalized.plaintiff === "Samsung Electronics" &&
                normalized.defendant === "Jamie Rivera",
              {
                expected: "Samsung Electronics / Jamie Rivera",
                actual: `${normalized.plaintiff} / ${normalized.defendant}`,
              },
            ),
            makeAssertion(
              "Opposing party stays on the plaintiff side",
              normalized.opposingParty === "Samsung Electronics",
              {
                expected: "Samsung Electronics",
                actual: normalized.opposingParty,
              },
            ),
          ];

          return {
            assertions,
            input: {
              title: "v. Jamie Rivera",
              opposingParty: "Samsung Electronics",
              clientName: "Jamie Rivera",
              partyRole: "DEFENDANT",
            },
            output: { normalized },
          };
        },
      },
      {
        id: "facts-intake-sanitization",
        name: "Facts, timeline, witness & damages sanitization",
        description:
          "Drops empty statements, invalid timeline dates, and non-positive damages while coercing invalid categories safely.",
        tags: ["facts", "damages", "schemas"],
        async execute() {
          const raw = {
            facts: [
              {
                statement: "Signed lease on March 1, 2024.",
                date: "2024-03-01",
                category: "BACKGROUND",
                source: "Lease.pdf",
              },
              {
                statement: "Landlord ignored demand letter.",
                date: "not-a-valid-date",
                category: "MADE_UP_CATEGORY",
              },
              {
                statement: "   ",
                category: "INCIDENT",
              },
            ],
            timeline: [
              {
                date: "2025-03-01",
                title: "Move-out",
                description: "Keys returned",
              },
              {
                date: "bad-date",
                title: "Should be dropped",
              },
            ],
            witnesses: [
              { name: "Jordan Patel", statement: "Saw clean apartment" },
              { name: "" },
            ],
            damages: [
              { category: "property", amount: 2000, description: "Deposit" },
              { category: "made_up_damage", amount: "450.50" },
              { category: "medical", amount: -100 },
              { category: "medical", amount: 0 },
              { category: "medical", amount: "NaN" },
            ],
            notes: "Extracted cleanly",
          };

          const normalized = normalizeFactsIntake(raw);

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Empty fact statements dropped",
              normalized.facts.length === 2,
              { expected: "2", actual: String(normalized.facts.length) },
            ),
            makeAssertion(
              "Invalid fact category coerced to OTHER and bad date omitted",
              normalized.facts[1]?.category === "OTHER" &&
                normalized.facts[1]?.date === undefined,
              {
                expected: "category=OTHER, date=undefined",
                actual: `category=${normalized.facts[1]?.category}, date=${String(normalized.facts[1]?.date)}`,
              },
            ),
            makeAssertion(
              "Invalid timeline entry dropped while valid ISO date kept",
              normalized.timeline.length === 1 &&
                normalized.timeline[0].date === "2025-03-01",
              {
                expected: "1 item with 2025-03-01",
                actual: JSON.stringify(normalized.timeline),
              },
            ),
            makeAssertion(
              "Blank witness names filtered out",
              normalized.witnesses.length === 1 &&
                normalized.witnesses[0].name === "Jordan Patel",
              { expected: "1 witness", actual: String(normalized.witnesses.length) },
            ),
            makeAssertion(
              "Non-positive / NaN damages rejected and unknown category coerced to other",
              normalized.damages.length === 2 &&
                normalized.damages[0].amount === 2000 &&
                normalized.damages[1].category === "other" &&
                normalized.damages[1].amount === 450.5,
              {
                expected: "2 positive damages",
                actual: JSON.stringify(normalized.damages),
              },
            ),
          ];

          return {
            assertions,
            input: { rawCounts: { facts: 3, timeline: 2, witnesses: 2, damages: 5 } },
            output: { normalized },
          };
        },
      },
      {
        id: "intake-prompt-grounding",
        name: "Case & facts intake prompt grounding",
        description:
          "Ensures intake prompts embed valid jurisdiction codes, claim types, damage categories, and uploaded-document grounding rules.",
        tags: ["prompts", "intake"],
        async execute() {
          const caseSys = buildCaseIntakeSystemPrompt();
          const caseUser = buildCaseIntakeUserPrompt(INTAKE_EVAL_FIXTURES[0].narrative);
          const factsSys = buildFactsIntakeSystemPrompt();
          const factsUser = buildFactsIntakeUserPrompt(
            INTAKE_EVAL_FIXTURES[0].narrative,
            {
              title: "Chen v. Oakridge Residential LLC",
              courtType: "SMALL_CLAIMS",
              jurisdiction: "ca-small-claims",
              plaintiff: "Maya Chen",
              defendant: "Oakridge Residential LLC",
              claims: ["security_deposit"],
            },
            "File: Lease.pdf — Security deposit $2,000 paid 2024-03-01.",
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Case intake system prompt enforces strict JSON & anti-hallucination",
              caseSys.includes("valid JSON") &&
                caseSys.includes("Do not invent parties"),
            ),
            makeAssertion(
              "Case intake user prompt embeds jurisdiction and claim catalogs",
              caseUser.includes("ca-small-claims") &&
                caseUser.includes("federal-northern-district-ca") &&
                caseUser.includes("security_deposit") &&
                caseUser.includes("breach_of_contract"),
            ),
            makeAssertion(
              "Facts intake system prompt prioritizes uploaded documents as primary source",
              factsSys.includes("primary source of truth") &&
                factsSys.includes("YYYY-MM-DD"),
            ),
            makeAssertion(
              "Facts intake user prompt includes document text and damage codes",
              factsUser.includes("Lease.pdf") &&
                factsUser.includes("lost_wages") &&
                factsUser.includes("property"),
            ),
          ];

          return {
            assertions,
            input: { fixtureId: INTAKE_EVAL_FIXTURES[0].id },
            output: {
              casePromptChars: caseUser.length,
              factsPromptChars: factsUser.length,
            },
          };
        },
      },
    ],
  },

  // ─── Suite 2: Legal Templates, Jurisdictions & Rule Packs ───────────
  {
    id: "legal-domain",
    name: "Legal Templates, Jurisdictions & Rule Packs",
    description:
      "Validates court-type resolution, claim element templates, plaintiff/defendant intake questions, and procedural rule pack merging.",
    category: "deterministic",
    tags: ["legal", "jurisdiction", "rule-packs"],
    cases: [
      {
        id: "small-claims-routing-and-filtering",
        name: "Court-type resolution & claim template filtering",
        description:
          "Ensures small claims jurisdictions force SMALL_CLAIMS court type and filter court-specific claim templates accurately.",
        tags: ["small-claims", "templates"],
        async execute() {
          const resolvedSmall = resolveCourtType("STATE", "ca-small-claims");
          const resolvedFed = resolveCourtType(
            "FEDERAL",
            "federal-northern-district-ca",
          );
          const smallTemplates = getClaimTemplatesForCourtType("SMALL_CLAIMS");
          const federalTemplates = getClaimTemplatesForCourtType("FEDERAL");
          const allHaveElements = CLAIM_TEMPLATES.every(
            (t) => t.elements.length >= 3,
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "ca-small-claims detected as small claims jurisdiction",
              isSmallClaimsJurisdiction("ca-small-claims") &&
                !isSmallClaimsJurisdiction("federal-northern-district-ca"),
            ),
            makeAssertion(
              "resolveCourtType upgrades STATE + small-claims jurisdiction to SMALL_CLAIMS",
              resolvedSmall === "SMALL_CLAIMS" && resolvedFed === "FEDERAL",
              {
                expected: "SMALL_CLAIMS / FEDERAL",
                actual: `${resolvedSmall} / ${resolvedFed}`,
              },
            ),
            makeAssertion(
              "Small claims template list includes security_deposit and breach_of_contract",
              smallTemplates.some((t) => t.type === "security_deposit") &&
                smallTemplates.some((t) => t.type === "breach_of_contract"),
            ),
            makeAssertion(
              "Federal template list excludes small-claims-only templates",
              !federalTemplates.some((t) => t.type === "security_deposit") &&
                federalTemplates.some((t) => t.type === "negligence"),
            ),
            makeAssertion(
              "Every claim template defines at least 3 legal elements",
              allHaveElements,
              {
                expected: "all >= 3 elements",
                actual: `${CLAIM_TEMPLATES.length} templates checked`,
              },
            ),
          ];

          return {
            assertions,
            output: {
              totalTemplates: CLAIM_TEMPLATES.length,
              smallClaimsCount: smallTemplates.length,
              federalCount: federalTemplates.length,
            },
          };
        },
      },
      {
        id: "prefill-claim-builder-integrity",
        name: "Client intake prefill claim builder integrity",
        description:
          "Verifies buildClaimsFromPrefill filters court-incompatible claims and initializes every legal element as unsatisfied.",
        tags: ["client-intake", "claims"],
        async execute() {
          const builtSmall = buildClaimsFromPrefill(
            {
              title: "Deposit Case",
              courtType: "STATE",
              jurisdiction: "ca-small-claims",
              courtName: "",
              caseNumber: "",
              plaintiff: "Maya Chen",
              defendant: "Oakridge LLC",
              opposingParty: "Oakridge LLC",
              claimTypes: ["security_deposit", "product_liability", "unknown_code"],
              notes: "",
            },
            "ca-small-claims",
          );

          const builtFederal = buildClaimsFromPrefill(
            {
              title: "SaaS Breach",
              courtType: "FEDERAL",
              jurisdiction: "federal-northern-district-ca",
              courtName: "",
              caseNumber: "",
              plaintiff: "Meridian Inc.",
              defendant: "Apex Corp.",
              opposingParty: "Apex Corp.",
              claimTypes: ["breach_of_contract", "fraud", "security_deposit"],
              notes: "",
            },
            "federal-northern-district-ca",
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Small claims prefill keeps security_deposit and filters non-small-claims product_liability",
              builtSmall.length === 1 && builtSmall[0].claimType === "security_deposit",
              {
                expected: "['security_deposit']",
                actual: JSON.stringify(builtSmall.map((c) => c.claimType)),
              },
            ),
            makeAssertion(
              "Federal prefill keeps breach_of_contract & fraud and excludes small-claims security_deposit",
              builtFederal.length === 2 &&
                builtFederal.some((c) => c.claimType === "breach_of_contract") &&
                builtFederal.some((c) => c.claimType === "fraud"),
              {
                expected: "['breach_of_contract', 'fraud']",
                actual: JSON.stringify(builtFederal.map((c) => c.claimType)),
              },
            ),
            makeAssertion(
              "All hydrated elements start with satisfied: false",
              [...builtSmall, ...builtFederal].every((claim) => {
                const elements = Array.isArray(claim.elements)
                  ? (claim.elements as Array<{ satisfied?: boolean }>)
                  : [];
                return (
                  elements.length > 0 &&
                  elements.every((el) => el.satisfied === false)
                );
              }),
            ),
          ];

          return {
            assertions,
            output: {
              smallBuilt: builtSmall.map((c) => ({
                claimType: c.claimType,
                elementCount: Array.isArray(c.elements) ? c.elements.length : 0,
              })),
              federalBuilt: builtFederal.map((c) => ({
                claimType: c.claimType,
                elementCount: Array.isArray(c.elements) ? c.elements.length : 0,
              })),
            },
          };
        },
      },
      {
        id: "intake-questions-plaintiff-and-defendant",
        name: "Plaintiff claim-specific & defendant intake questions",
        description:
          "Verifies claim-specific follow-up questions attach cleanly without duplicates and defense mode returns defense questions.",
        tags: ["intake", "questions"],
        async execute() {
          const depositQs = getIntakeQuestionsForClaims(["security_deposit"]);
          const multiQs = getIntakeQuestionsForClaims([
            "negligence",
            "breach_of_contract",
            "negligence",
          ]);
          const defendantQs = getDefendantIntakeQuestions();
          const uniqueMultiIds = new Set(multiQs.map((q) => q.id));

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Security deposit includes move_out_date and itemized_statement",
              depositQs.some((q) => q.id === "move_out_date") &&
                depositQs.some((q) => q.id === "itemized_statement"),
            ),
            makeAssertion(
              "Duplicate claim types do not produce duplicate question IDs",
              uniqueMultiIds.size === multiQs.length,
              {
                expected: `${uniqueMultiIds.size} unique`,
                actual: `${multiQs.length} total`,
              },
            ),
            makeAssertion(
              "Multi-claim question catalog covers negligence & breach_of_contract",
              uniqueMultiIds.has("duty_breach") &&
                uniqueMultiIds.has("causation_link") &&
                uniqueMultiIds.has("contract_terms") &&
                uniqueMultiIds.has("performance"),
            ),
            makeAssertion(
              "Defendant intake covers service, admissions/denials, affirmative defenses & counterclaims",
              defendantQs.some((q) => q.id === "opposing_identity") &&
                defendantQs.some((q) => q.id === "complaint_served") &&
                defendantQs.some((q) => q.id === "admissions_denials") &&
                defendantQs.some((q) => q.id === "affirmative_defenses") &&
                defendantQs.some((q) => q.id === "counterclaims"),
            ),
          ];

          return {
            assertions,
            output: {
              depositQuestionCount: depositQs.length,
              multiClaimQuestionCount: multiQs.length,
              defendantQuestionCount: defendantQs.length,
            },
          };
        },
      },
      {
        id: "procedural-rule-pack-routing-and-merge",
        name: "Procedural rule pack routing & checklist deduplication",
        description:
          "Tests exact & fallback jurisdiction pack resolution and case-insensitive merging with AI-generated checklists.",
        tags: ["procedure", "rule-packs"],
        async execute() {
          const caSmall = getProceduralRulePack("ca-small-claims");
          const nySmallFallback = getProceduralRulePack("ny-small-claims");
          const sdnyFallback = getProceduralRulePack("federal-southern-district-ny");
          const stateFallback = getProceduralRulePack("tx-district");

          const existingReq =
            caSmall?.items[0]?.requirement.toUpperCase() ?? "";
          const merged = mergeProceduralChecklist(
            [{ requirement: existingReq, met: true, notes: "Verified by counsel" }],
            caSmall,
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Exact CA small claims pack resolved with Cal. Code Civ. Proc. citation",
              caSmall?.jurisdiction === "ca-small-claims" &&
                caSmall.items.some((i) => i.citation?.includes("116.221")),
            ),
            makeAssertion(
              "Non-CA small claims falls back to small claims rule pack",
              nySmallFallback?.jurisdiction === "ca-small-claims",
            ),
            makeAssertion(
              "Federal district falls back to federal FRCP 8/11 pack",
              sdnyFallback?.jurisdiction === "federal-northern-district-ca" &&
                sdnyFallback.items.some((i) => i.id === "frcp_8"),
            ),
            makeAssertion(
              "State court falls back to state procedural pack",
              stateFallback?.jurisdiction === "ca-state",
            ),
            makeAssertion(
              "mergeProceduralChecklist deduplicates case-insensitively and preserves met=true",
              merged.length === (caSmall?.items.length ?? 0) &&
                merged[0]?.met === true,
              {
                expected: `${caSmall?.items.length ?? 0} unique items, first met=true`,
                actual: `${merged.length} items, first met=${String(merged[0]?.met)}`,
              },
            ),
          ];

          return {
            assertions,
            output: {
              mergedCount: merged.length,
              resolvedPacks: {
                caSmall: caSmall?.jurisdiction,
                nySmallFallback: nySmallFallback?.jurisdiction,
                sdnyFallback: sdnyFallback?.jurisdiction,
                stateFallback: stateFallback?.jurisdiction,
              },
            },
          };
        },
      },
    ],
  },

  // ─── Suite 3: Analysis, Drafting & Review Prompt Contracts ──────────
  {
    id: "litigation-prompts",
    name: "Analysis, Drafting & Review Prompt Contracts",
    description:
      "Audits prompt contracts across legal analysis, complaint/motion/answer drafting, partner review, adaptive intake, and case chat.",
    category: "deterministic",
    tags: ["prompts", "analysis", "drafting", "review"],
    cases: [
      {
        id: "case-context-and-analysis-prompt",
        name: "CaseContext assembly & Iqbal/Twombly analysis prompt",
        description:
          "Verifies buildCaseContext hydrates claim elements and buildAnalysisUserPrompt enforces plausibility and element mapping JSON.",
        tags: ["analysis", "iqbal-twombly"],
        async execute() {
          const ctx = buildCaseContext(
            {
              title: "Chen v. Oakridge Residential LLC",
              courtType: "SMALL_CLAIMS",
              jurisdiction: "ca-small-claims",
              plaintiff: "Maya Chen",
              defendant: "Oakridge Residential LLC",
            },
            [{ claimType: "security_deposit", elements: null }],
            CLAIM_TEMPLATES,
            [
              {
                statement: "Paid $2,000 security deposit.",
                date: new Date("2024-03-01T00:00:00Z"),
                category: "DAMAGES",
              },
            ],
            [
              {
                date: new Date("2025-03-01T00:00:00Z"),
                title: "Moved out",
                description: "Keys returned",
              },
            ],
            [{ name: "Jordan Patel", statement: "Observed move-out" }],
            [{ category: "property", amount: 2000, description: "Deposit" }],
            [{ title: "Lease.pdf", type: "DOCUMENT" }],
          );

          const sys = buildAnalysisSystemPrompt();
          const user = buildAnalysisUserPrompt(ctx);

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "buildCaseContext hydrates claim label & elements from CLAIM_TEMPLATES",
              ctx.claims[0]?.label === "Security Deposit Dispute" &&
                ctx.claims[0]?.elements.length === 5,
            ),
            makeAssertion(
              "Analysis system prompt cites Iqbal/Twombly and real-case-only rule",
              sys.includes("Iqbal/Twombly") &&
                sys.includes("real, well-known cases only"),
            ),
            makeAssertion(
              "Analysis user prompt includes required JSON keys",
              user.includes('"elementMapping"') &&
                user.includes('"dismissalRisk"') &&
                user.includes('"claimStrength"') &&
                user.includes('"proceduralChecklist"'),
            ),
            makeAssertion(
              "Analysis user prompt injects facts, witness, damages, and evidence",
              user.includes("Paid $2,000 security deposit") &&
                user.includes("Jordan Patel") &&
                user.includes("2,000") &&
                user.includes("Lease.pdf"),
            ),
          ];

          return {
            assertions,
            output: {
              hydratedElements: ctx.claims[0]?.elements.length ?? 0,
              promptChars: user.length,
            },
          };
        },
      },
      {
        id: "complaint-drafting-prompt-structure",
        name: "Complaint drafting prompt section contract",
        description:
          "Ensures complaint drafting prompts specify required pleading sections, numbered paragraphs, and structured JSON output.",
        tags: ["drafting", "complaint"],
        async execute() {
          const sys = buildDraftingSystemPrompt();
          const user = buildDraftingUserPrompt(STRONG_DEPOSIT_CASE_CONTEXT);

          const requiredSections = [
            "CAPTION",
            "JURISDICTION AND VENUE",
            "PARTIES",
            "FACTUAL ALLEGATIONS",
            "CAUSES OF ACTION",
            "PRAYER FOR RELIEF",
            "SIGNATURE BLOCK",
          ];
          const missing = requiredSections.filter((s) => !sys.includes(s));

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "All required pleading sections mandated in system prompt",
              missing.length === 0,
              {
                expected: "0 missing sections",
                actual: missing.length ? `Missing: ${missing.join(", ")}` : "All 7 present",
              },
            ),
            makeAssertion(
              "System prompt requires numbered paragraphs and Iqbal/Twombly survival",
              sys.includes("numbered paragraphs") && sys.includes("Iqbal/Twombly"),
            ),
            makeAssertion(
              "User prompt includes parties, claims, facts, damages, and sections JSON schema",
              user.includes("Maya Chen") &&
                user.includes("Oakridge Residential LLC") &&
                user.includes('"sections"') &&
                user.includes('"citations"'),
            ),
          ];

          return {
            assertions,
            output: {
              requiredSectionsChecked: requiredSections.length,
              promptChars: user.length,
            },
          };
        },
      },
      {
        id: "motion-answer-amendment-routing",
        name: "Answer, motion & amendment prompt routing",
        description:
          "Verifies draftTypeFromRequest routing and specialized system/user prompts for Answers and Motions.",
        tags: ["drafting", "motions", "defense"],
        async execute() {
          const complaintRoute = draftTypeFromRequest(undefined);
          const answerRoute = draftTypeFromRequest("ANSWER");
          const motionDefaultRoute = draftTypeFromRequest("MOTION");
          const motionCompelRoute = draftTypeFromRequest("MOTION", "MOTION_TO_COMPEL");
          const amendmentRoute = draftTypeFromRequest("AMENDMENT");

          const answerSys = buildAnswerSystemPrompt();
          const answerUser = buildAnswerUserPrompt(STRONG_DEPOSIT_CASE_CONTEXT);
          const motionSys = buildMotionSystemPrompt("MTD_RESPONSE");
          const motionUser = buildMotionUserPrompt(
            STRONG_DEPOSIT_CASE_CONTEXT,
            "MTD_RESPONSE",
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Default draft type resolves to COMPLAINT",
              complaintRoute.draftType === "COMPLAINT",
            ),
            makeAssertion(
              "ANSWER and AMENDMENT route accurately",
              answerRoute.draftType === "ANSWER" &&
                amendmentRoute.draftType === "AMENDMENT",
            ),
            makeAssertion(
              "MOTION defaults to MTD_RESPONSE and preserves explicit motionKind",
              motionDefaultRoute.motionKind === "MTD_RESPONSE" &&
                motionCompelRoute.motionKind === "MOTION_TO_COMPEL",
            ),
            makeAssertion(
              "Answer prompt includes affirmative defenses and defendant context",
              answerSys.includes("affirmative defenses") &&
                answerUser.includes("Oakridge Residential LLC"),
            ),
            makeAssertion(
              "Motion prompt labels Opposition to Motion to Dismiss with JSON schema",
              motionSys.includes("Opposition to Motion to Dismiss") &&
                motionUser.includes('"sections"'),
            ),
          ];

          return {
            assertions,
            output: {
              routes: {
                complaintRoute,
                answerRoute,
                motionDefaultRoute,
                motionCompelRoute,
                amendmentRoute,
              },
            },
          };
        },
      },
      {
        id: "draft-review-and-chat-guardrails",
        name: "Partner review schema & case chat non-legal-advice guardrail",
        description:
          "Verifies review prompts require hallucination flags & Iqbal/Twombly ratings, and case chat enforces non-legal-advice framing.",
        tags: ["review", "chat", "guardrails"],
        async execute() {
          const reviewSys = buildDraftReviewSystemPrompt();
          const reviewUser = buildDraftReviewUserPrompt({
            caseTitle: STRONG_DEPOSIT_CASE_CONTEXT.title,
            jurisdiction: STRONG_DEPOSIT_CASE_CONTEXT.jurisdiction,
            draftType: "COMPLAINT",
            sections: DEFECTIVE_DRAFT_SECTIONS,
          });
          const chatSys = buildCaseChatSystemPrompt(STRONG_DEPOSIT_CASE_CONTEXT);

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Draft review evaluates Twombly/Iqbal, jurisdiction/venue, and conclusory language",
              reviewSys.includes("Twombly/Iqbal") &&
                reviewSys.includes("conclusory language"),
            ),
            makeAssertion(
              "Draft review JSON schema requests overallScore, filingReady, missingElements & hallucinationFlags",
              reviewUser.includes('"overallScore"') &&
                reviewUser.includes('"filingReady"') &&
                reviewUser.includes('"missingElements"') &&
                reviewUser.includes('"hallucinationFlags"'),
            ),
            makeAssertion(
              "Case chat system prompt includes non-legal-advice disclaimer guardrail",
              chatSys.includes("not the client's lawyer") &&
                chatSys.includes("do not give definitive legal advice"),
            ),
            makeAssertion(
              "Case chat grounds responses in embedded JSON case record",
              chatSys.includes("Oakridge Residential LLC") &&
                chatSys.includes("Maya Chen"),
            ),
          ];

          return {
            assertions,
            output: {
              reviewPromptChars: reviewUser.length,
              chatPromptChars: chatSys.length,
            },
          };
        },
      },
      {
        id: "adaptive-intake-prompt-contracts",
        name: "Adaptive intake plaintiff/defendant prompt contracts",
        description:
          "Confirms adaptive intake prompts distinguish plaintiff vs defense roles, bound questions to catalog, and track answered IDs.",
        tags: ["adaptive-intake", "prompts"],
        async execute() {
          const plaintiffSys = buildAdaptiveIntakeSystemPrompt("PLAINTIFF");
          const defenseSys = buildAdaptiveIntakeSystemPrompt("DEFENDANT");
          const userPrompt = buildAdaptiveIntakeUserPrompt({
            caseTitle: "Chen v. Oakridge",
            jurisdiction: "ca-small-claims",
            claimTypes: ["security_deposit"],
            narrative: INTAKE_EVAL_FIXTURES[0].narrative,
            priorMessages: [{ role: "user", content: "Moved out March 1, 2025." }],
            questionCatalog: getIntakeQuestionsForClaims(["security_deposit"]),
            answeredIds: ["move_out_date"],
          });
          const mergePrompt = buildAdaptiveAnswerMergePrompt({
            questionId: "itemized_statement",
            question: "Did the landlord send an itemized statement?",
            answer: "No, they never sent anything after 21 days.",
            existingFacts: ["Moved out March 1, 2025."],
          });

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "System prompt differentiates plaintiff vs defense framing",
              plaintiffSys.includes("plaintiff") && defenseSys.includes("defense"),
            ),
            makeAssertion(
              "System prompt includes conversational assistantMessage guidance and few-shots",
              plaintiffSys.includes("good vs bad") &&
                plaintiffSys.includes("without duplicating nextQuestions[0].prompt") &&
                plaintiffSys.includes("legal advice"),
            ),
            makeAssertion(
              "User prompt restricts follow-ups to catalog (max 3) and lists answeredIds",
              userPrompt.includes("max 3 at a time") &&
                userPrompt.includes("Already answered question ids: move_out_date"),
            ),
            makeAssertion(
              "User prompt schema includes assistantMessage and optional spokenMessage",
              userPrompt.includes('"spokenMessage"') &&
                userPrompt.includes('"assistantMessage"'),
            ),
            makeAssertion(
              "Answer merge prompt outputs factsToAdd and timelineToAdd schema",
              mergePrompt.includes('"factsToAdd"') &&
                mergePrompt.includes('"timelineToAdd"'),
            ),
          ];

          return {
            assertions,
            output: { userPromptChars: userPrompt.length },
          };
        },
      },
    ],
  },

  // ─── Suite 4: Public Client Intake & Workflow Guardrails ────────────
  {
    id: "client-intake-safety",
    name: "Public Client Intake & Workflow Guardrails",
    description:
      "Validates public intake slug security, token link expiration/revocation enforcement, workflow progression, and JSON fence recovery.",
    category: "deterministic",
    tags: ["security", "client-intake", "workflow"],
    cases: [
      {
        id: "intake-slug-normalization-and-reserved-guards",
        name: "Public firm intake slug normalization & reserved route guards",
        description:
          "Blocks reserved application paths (admin, api, dashboard, settings) and normalizes firm names to safe URL slugs.",
        tags: ["security", "routing"],
        async execute() {
          const normalized = normalizeIntakeSlug("  Smith & Partners LLP! ");
          const valid = validateIntakeSlug("Smith & Partners LLP");
          const adminCheck = validateIntakeSlug("admin");
          const apiCheck = validateIntakeSlug("API");
          const shortCheck = validateIntakeSlug("ab");

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Human firm name normalizes to lowercase hyphenated slug",
              normalized === "smith-partners-llp" &&
                valid.ok &&
                valid.slug === "smith-partners-llp",
              { expected: "smith-partners-llp", actual: normalized },
            ),
            makeAssertion(
              "Reserved slug 'admin' is rejected",
              !adminCheck.ok,
              { expected: "ok=false", actual: JSON.stringify(adminCheck) },
            ),
            makeAssertion(
              "Reserved slug 'API' (case-insensitive) is rejected",
              !apiCheck.ok,
            ),
            makeAssertion(
              "Slugs shorter than 3 chars are rejected",
              !shortCheck.ok,
            ),
          ];

          return {
            assertions,
            output: { normalized, adminCheck, shortCheck },
          };
        },
      },
      {
        id: "client-intake-link-state-enforcement",
        name: "Client intake link revocation, expiry & completion guards",
        description:
          "Ensures revoked, expired, missing, and completed links are rejected while active links proceed.",
        tags: ["security", "client-intake"],
        async execute() {
          const missingErr = clientIntakeLinkError(null);
          const revokedErr = clientIntakeLinkError(
            makeMockIntakeLink({ revokedAt: new Date("2025-01-01T00:00:00Z") }),
          );
          const expiredErr = clientIntakeLinkError(
            makeMockIntakeLink({ expiresAt: new Date(Date.now() - 60_000) }),
          );
          const completedErr = clientIntakeLinkError(
            makeMockIntakeLink({ status: "COMPLETED", intakePhase: "complete" }),
          );
          const activeErr = clientIntakeLinkError(
            makeMockIntakeLink({
              status: "IN_PROGRESS",
              expiresAt: new Date(Date.now() + 86_400_000),
            }),
          );

          const assertions: EvalAssertion[] = [
            makeAssertion("Null link returns not_found", missingErr === "not_found"),
            makeAssertion("Revoked link returns revoked", revokedErr === "revoked"),
            makeAssertion("Expired link returns expired", expiredErr === "expired"),
            makeAssertion(
              "Completed link returns completed",
              completedErr === "completed",
            ),
            makeAssertion(
              "Active unexpired link passes validation (null error)",
              activeErr === null,
            ),
          ];

          return {
            assertions,
            output: { missingErr, revokedErr, expiredErr, completedErr, activeErr },
          };
        },
      },
      {
        id: "case-workflow-step-progression",
        name: "Litigation workflow progress & AI JSON fence recovery",
        description:
          "Checks setup→facts→analysis→draft→review progression math and parseAiJson resilience.",
        tags: ["workflow", "parsing"],
        async execute() {
          const early = computeCaseWorkflowProgress({
            pathname: "/cases/c1/facts",
            claimCount: 1,
            factsCount: 1,
            evidenceCount: 0,
            analysesCount: 0,
            draftsCount: 0,
            caseStatus: "SETUP",
          });

          const readyForReview = computeCaseWorkflowProgress({
            pathname: "/cases/c1/review",
            claimCount: 2,
            factsCount: 5,
            evidenceCount: 2,
            analysesCount: 1,
            draftsCount: 1,
            caseStatus: "REVIEW",
          });

          const parsedFence = parseCompletionJson<{ overallScore?: number }>(
            '```json\n{"overallScore": 84}\n```',
          );

          const assertions: EvalAssertion[] = [
            makeAssertion(
              "Early matter marks setup complete, facts current, and later steps upcoming",
              early.setup === "complete" &&
                early.facts === "current" &&
                early.analysis === "upcoming" &&
                early.draft === "upcoming" &&
                early.review === "upcoming",
              {
                expected: "setup=complete, facts=current, rest=upcoming",
                actual: JSON.stringify(early),
              },
            ),
            makeAssertion(
              "Reviewed matter marks all five workflow stages complete",
              Object.values(readyForReview).every((s) => s === "complete"),
              {
                expected: "all complete",
                actual: JSON.stringify(readyForReview),
              },
            ),
            makeAssertion(
              "parseAiJson recovers fenced JSON response cleanly",
              parsedFence.overallScore === 84,
              { expected: "84", actual: String(parsedFence.overallScore) },
            ),
          ];

          return {
            assertions,
            output: { early, readyForReview, parsedFence },
          };
        },
      },
    ],
  },
];

export async function runDeterministicCase(
  suite: EvalSuiteDefinition,
  evalCase: EvalCaseDef,
): Promise<EvalCaseOutcome> {
  const start = Date.now();
  try {
    const res = await evalCase.execute();
    const durationMs = Date.now() - start;
    const score = computeAssertionScore(res.assertions);
    const passed =
      res.assertions.length > 0 && res.assertions.every((a) => a.pass);

    return {
      suiteId: suite.id,
      suiteName: suite.name,
      caseId: evalCase.id,
      caseName: evalCase.name,
      category: "deterministic",
      passed,
      skipped: false,
      score,
      durationMs,
      promptTokens: 0,
      completionTokens: 0,
      assertions: res.assertions,
      input: res.input,
      output: res.output,
    };
  } catch (error) {
    const durationMs = Date.now() - start;
    const message = error instanceof Error ? error.message : String(error);
    return {
      suiteId: suite.id,
      suiteName: suite.name,
      caseId: evalCase.id,
      caseName: evalCase.name,
      category: "deterministic",
      passed: false,
      skipped: false,
      score: 0,
      durationMs,
      promptTokens: 0,
      completionTokens: 0,
      assertions: [
        {
          name: "Case executed without runtime error",
          pass: false,
          weight: 1,
          detail: message,
        },
      ],
      error: message,
    };
  }
}
