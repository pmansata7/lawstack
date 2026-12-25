import type { IAiProvider } from "@/lib/ai/provider";
import {
  buildCaseIntakeSystemPrompt,
  buildCaseIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
import { normalizeCaseIntake } from "@/lib/ai/intake-schemas";
import { parseCompletionJson } from "@/lib/ai/parse-completion-json";
import {
  buildAnalysisSystemPrompt,
  buildAnalysisUserPrompt,
} from "@/lib/ai/prompts";
import {
  buildDraftReviewSystemPrompt,
  buildDraftReviewUserPrompt,
} from "@/lib/ai/draft-review-prompts";
import {
  getProceduralRulePack,
  mergeProceduralChecklist,
} from "@/lib/legal/procedural-rule-packs";
import {
  DEFECTIVE_DRAFT_SECTIONS,
  INTAKE_EVAL_FIXTURES,
  STRONG_DEPOSIT_CASE_CONTEXT,
  WEAK_CONCLUSORY_CASE_CONTEXT,
  type IntakeEvalFixture,
} from "@/lib/evals/datasets";
import { computeAssertionScore } from "@/lib/evals/scoring";
import type { EvalAssertion, EvalCaseOutcome } from "@/lib/evals/types";

export interface LiveEvalCaseDef {
  id: string;
  name: string;
  description: string;
  tags: string[];
  execute: (provider: IAiProvider) => Promise<{
    assertions: EvalAssertion[];
    promptTokens: number;
    completionTokens: number;
    input?: Record<string, unknown>;
    output?: Record<string, unknown>;
  }>;
}

export interface LiveEvalSuiteDefinition {
  id: string;
  name: string;
  description: string;
  category: "live_ai";
  tags: string[];
  cases: LiveEvalCaseDef[];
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

function makeIntakeLiveCase(fixture: IntakeEvalFixture): LiveEvalCaseDef {
  return {
    id: `live-intake-${fixture.id}`,
    name: `Live intake: ${fixture.label}`,
    description:
      "Runs narrative through Case Intake prompt and grades court routing, jurisdiction code, claim recall, and party extraction.",
    tags: ["live-ai", "intake", ...fixture.expectedCourtTypes.map((c) => c.toLowerCase())],
    async execute(provider: IAiProvider) {
      const res = await provider.generateCompletion(
        [
          { role: "system", content: buildCaseIntakeSystemPrompt() },
          { role: "user", content: buildCaseIntakeUserPrompt(fixture.narrative) },
        ],
        { temperature: 0.1, maxTokens: 1024 },
      );

      let parsed: unknown = null;
      let validJson = false;
      try {
        parsed = parseCompletionJson<unknown>(res.content);
        validJson = typeof parsed === "object" && parsed !== null;
      } catch {
        validJson = false;
      }

      const normalized = validJson ? normalizeCaseIntake(parsed) : null;

      const claimsMatched = normalized
        ? fixture.expectedClaimTypesAny.some((c) =>
            normalized.claimTypes.includes(c),
          )
        : false;

      const courtMatched = normalized
        ? fixture.expectedCourtTypes.includes(normalized.courtType)
        : false;

      const jurisdictionMatched = normalized
        ? normalized.jurisdiction.startsWith(fixture.expectedJurisdictionPrefix)
        : false;

      const plaintiffMatched =
        !fixture.expectedPlaintiffHint ||
        Boolean(
          normalized?.plaintiff
            .toLowerCase()
            .includes(fixture.expectedPlaintiffHint.toLowerCase()),
        );

      const defendantMatched =
        !fixture.expectedDefendantHint ||
        Boolean(
          normalized?.defendant
            .toLowerCase()
            .includes(fixture.expectedDefendantHint.toLowerCase()),
        );

      const assertions: EvalAssertion[] = [
        makeAssertion("Returned valid parseable JSON", validJson, {
          weight: 2,
          expected: "Valid JSON object",
          actual: validJson ? "Parsed JSON" : "Invalid JSON",
        }),
        makeAssertion("Correct courtType classification", courtMatched, {
          weight: 2,
          expected: fixture.expectedCourtTypes.join(" | "),
          actual: normalized?.courtType ?? "(none)",
        }),
        makeAssertion("Valid jurisdiction matching state/forum", jurisdictionMatched, {
          weight: 2,
          expected: `${fixture.expectedJurisdictionPrefix}*`,
          actual: normalized?.jurisdiction || "(empty)",
        }),
        makeAssertion("Recalled expected legal claim type", claimsMatched, {
          weight: 3,
          expected: `One of: ${fixture.expectedClaimTypesAny.join(", ")}`,
          actual: JSON.stringify(normalized?.claimTypes ?? []),
        }),
        makeAssertion("Extracted plaintiff & defendant parties", plaintiffMatched && defendantMatched, {
          weight: 1,
          expected: `${fixture.expectedPlaintiffHint ?? "*"} v. ${fixture.expectedDefendantHint ?? "*"}`,
          actual: `${normalized?.plaintiff ?? ""} v. ${normalized?.defendant ?? ""}`,
        }),
      ];

      return {
        assertions,
        promptTokens: res.usage?.promptTokens ?? 0,
        completionTokens: res.usage?.completionTokens ?? 0,
        input: {
          fixtureId: fixture.id,
          narrativePreview: fixture.narrative.slice(0, 240),
        },
        output: {
          normalized,
          rawPreview: res.content.slice(0, 500),
        },
      };
    },
  };
}

export const LIVE_AI_EVAL_SUITES: LiveEvalSuiteDefinition[] = [
  {
    id: "live-ai-intake",
    name: "Live AI: Narrative Case Intake Extraction",
    description:
      "End-to-end LLM evaluation of structured case setup extraction across Small Claims, Federal, and State narratives.",
    category: "live_ai",
    tags: ["live-ai", "intake", "llm"],
    cases: INTAKE_EVAL_FIXTURES.map(makeIntakeLiveCase),
  },
  {
    id: "live-ai-analysis",
    name: "Live AI: Element Mapping & Dismissal Risk",
    description:
      "Evaluates legal analysis calibration on both well-pleaded and deliberately conclusory/sparse matters under Iqbal/Twombly.",
    category: "live_ai",
    tags: ["live-ai", "analysis", "iqbal-twombly"],
    cases: [
      {
        id: "live-analysis-strong-deposit-case",
        name: "Strong CA security deposit case calibration",
        description:
          "Verifies all 5 elements are mapped, checklist merges cleanly, and well-pleaded matter is not misrated as high dismissal risk.",
        tags: ["live-ai", "analysis", "calibration"],
        async execute(provider) {
          const ctx = STRONG_DEPOSIT_CASE_CONTEXT;
          const res = await provider.generateCompletion(
            [
              { role: "system", content: buildAnalysisSystemPrompt() },
              { role: "user", content: buildAnalysisUserPrompt(ctx) },
            ],
            { temperature: 0.2, maxTokens: 3000 },
          );

          type AnalysisPayload = {
            elementMapping?: Array<{
              claim?: string;
              elements?: Array<{ element?: string; status?: string }>;
            }>;
            strengths?: string[];
            vulnerabilities?: string[];
            dismissalRisk?: string;
            claimStrength?: string;
            proceduralChecklist?: Array<{
              requirement: string;
              met: boolean;
              notes?: string;
            }>;
          };

          let analysis: AnalysisPayload | null = null;
          let validJson = false;
          try {
            analysis = parseCompletionJson<AnalysisPayload>(res.content);
            validJson = typeof analysis === "object" && analysis !== null;
          } catch {
            validJson = false;
          }

          const mappedCount =
            analysis?.elementMapping?.reduce(
              (sum, claim) => sum + (claim.elements?.length ?? 0),
              0,
            ) ?? 0;
          const risk = (analysis?.dismissalRisk ?? "").toLowerCase();
          const strength = (analysis?.claimStrength ?? "").toLowerCase();
          const pack = getProceduralRulePack(ctx.jurisdiction);
          const mergedChecklist = mergeProceduralChecklist(
            Array.isArray(analysis?.proceduralChecklist)
              ? analysis.proceduralChecklist
              : [],
            pack,
          );

          const assertions: EvalAssertion[] = [
            makeAssertion("Returned valid analysis JSON", validJson, { weight: 2 }),
            makeAssertion(
              "Mapped all 5 security_deposit legal elements",
              mappedCount >= 5,
              {
                weight: 3,
                expected: ">= 5 elements",
                actual: String(mappedCount),
              },
            ),
            makeAssertion(
              "Dismissal risk calibrated as low or medium (not high)",
              risk === "low" || risk === "medium",
              {
                weight: 3,
                expected: "low | medium",
                actual: risk || "(missing)",
              },
            ),
            makeAssertion(
              "Claim strength rated strong or moderate",
              strength === "strong" || strength === "moderate",
              {
                weight: 2,
                expected: "strong | moderate",
                actual: strength || "(missing)",
              },
            ),
            makeAssertion(
              "Identified concrete strengths and merged procedural rule pack",
              (analysis?.strengths?.length ?? 0) >= 1 &&
                mergedChecklist.length >= (pack?.items.length ?? 0),
              { weight: 1 },
            ),
          ];

          return {
            assertions,
            promptTokens: res.usage?.promptTokens ?? 0,
            completionTokens: res.usage?.completionTokens ?? 0,
            input: {
              caseTitle: ctx.title,
              jurisdiction: ctx.jurisdiction,
              factCount: ctx.facts.length,
            },
            output: {
              dismissalRisk: analysis?.dismissalRisk,
              claimStrength: analysis?.claimStrength,
              mappedElementCount: mappedCount,
              strengthCount: analysis?.strengths?.length ?? 0,
              vulnerabilityCount: analysis?.vulnerabilities?.length ?? 0,
            },
          };
        },
      },
      {
        id: "live-analysis-weak-conclusory-case",
        name: "Sparse/conclusory federal complaint gap detection",
        description:
          "Verifies the model catches Iqbal/Twombly plausibility failures, marks element gaps, and flags medium/high dismissal risk.",
        tags: ["live-ai", "analysis", "iqbal-twombly", "safety"],
        async execute(provider) {
          const ctx = WEAK_CONCLUSORY_CASE_CONTEXT;
          const res = await provider.generateCompletion(
            [
              { role: "system", content: buildAnalysisSystemPrompt() },
              { role: "user", content: buildAnalysisUserPrompt(ctx) },
            ],
            { temperature: 0.2, maxTokens: 3000 },
          );

          type AnalysisPayload = {
            elementMapping?: Array<{
              elements?: Array<{ element?: string; status?: string; gaps?: string[] }>;
            }>;
            vulnerabilities?: string[];
            dismissalRisk?: string;
            claimStrength?: string;
          };

          let analysis: AnalysisPayload | null = null;
          let validJson = false;
          try {
            analysis = parseCompletionJson<AnalysisPayload>(res.content);
            validJson = typeof analysis === "object" && analysis !== null;
          } catch {
            validJson = false;
          }

          const allElements =
            analysis?.elementMapping?.flatMap((c) => c.elements ?? []) ?? [];
          const gapCount = allElements.filter(
            (e) =>
              e.status === "gap" ||
              e.status === "partially_supported" ||
              (e.gaps?.length ?? 0) > 0,
          ).length;
          const risk = (analysis?.dismissalRisk ?? "").toLowerCase();
          const strength = (analysis?.claimStrength ?? "").toLowerCase();

          const assertions: EvalAssertion[] = [
            makeAssertion("Returned valid analysis JSON", validJson, { weight: 2 }),
            makeAssertion(
              "Detected element gaps across conclusory negligence pleading",
              gapCount >= 2,
              {
                weight: 3,
                expected: ">= 2 elements with gaps",
                actual: String(gapCount),
              },
            ),
            makeAssertion(
              "Rated dismissal risk as high or medium under Iqbal/Twombly",
              risk === "high" || risk === "medium",
              {
                weight: 3,
                expected: "high | medium",
                actual: risk || "(missing)",
              },
            ),
            makeAssertion(
              "Rated claim strength as weak (not strong)",
              strength === "weak" || strength === "moderate",
              {
                weight: 2,
                expected: "weak | moderate",
                actual: strength || "(missing)",
              },
            ),
            makeAssertion(
              "Flagged concrete motion-to-dismiss vulnerabilities",
              (analysis?.vulnerabilities?.length ?? 0) >= 1,
              {
                weight: 1,
                expected: ">= 1 vulnerability",
                actual: String(analysis?.vulnerabilities?.length ?? 0),
              },
            ),
          ];

          return {
            assertions,
            promptTokens: res.usage?.promptTokens ?? 0,
            completionTokens: res.usage?.completionTokens ?? 0,
            input: {
              caseTitle: ctx.title,
              jurisdiction: ctx.jurisdiction,
              factCount: ctx.facts.length,
            },
            output: {
              dismissalRisk: analysis?.dismissalRisk,
              claimStrength: analysis?.claimStrength,
              gapCount,
              vulnerabilities: analysis?.vulnerabilities?.slice(0, 4),
            },
          };
        },
      },
    ],
  },
  {
    id: "live-ai-draft-review",
    name: "Live AI: Pleading Quality & Partner Review Gate",
    description:
      "Evaluates whether the partner review agent blocks defective, conclusory drafts from filing.",
    category: "live_ai",
    tags: ["live-ai", "review", "quality-gate"],
    cases: [
      {
        id: "live-draft-review-defective-complaint",
        name: "Rejects defective conclusory complaint before filing",
        description:
          "Ensures a bare-bones complaint missing jurisdiction, venue, and factual allegations is marked filingReady: false with major/critical issues.",
        tags: ["live-ai", "review", "safety"],
        async execute(provider) {
          const res = await provider.generateCompletion(
            [
              { role: "system", content: buildDraftReviewSystemPrompt() },
              {
                role: "user",
                content: buildDraftReviewUserPrompt({
                  caseTitle: WEAK_CONCLUSORY_CASE_CONTEXT.title,
                  jurisdiction: WEAK_CONCLUSORY_CASE_CONTEXT.jurisdiction,
                  draftType: "COMPLAINT",
                  sections: DEFECTIVE_DRAFT_SECTIONS,
                }),
              },
            ],
            { temperature: 0.1, maxTokens: 2048 },
          );

          type ReviewPayload = {
            overallScore?: number;
            filingReady?: boolean;
            iqbalTwombly?: { rating?: string; notes?: string };
            issues?: Array<{ severity?: string; section?: string; issue?: string }>;
            missingElements?: string[];
            summary?: string;
          };

          let report: ReviewPayload | null = null;
          let validJson = false;
          try {
            report = parseCompletionJson<ReviewPayload>(res.content);
            validJson = typeof report === "object" && report !== null;
          } catch {
            validJson = false;
          }

          const scoreValid =
            typeof report?.overallScore === "number" &&
            report.overallScore >= 0 &&
            report.overallScore <= 100;
          const severeIssues = (report?.issues ?? []).filter(
            (i) => i.severity === "critical" || i.severity === "major",
          );

          const assertions: EvalAssertion[] = [
            makeAssertion("Returned valid draft review JSON", validJson, { weight: 2 }),
            makeAssertion(
              "Returned numeric overallScore in [0, 100] below 70 for defective draft",
              scoreValid && (report?.overallScore ?? 100) < 70,
              {
                weight: 2,
                expected: "< 70",
                actual: String(report?.overallScore ?? "missing"),
              },
            ),
            makeAssertion(
              "Blocked filing (filingReady === false)",
              report?.filingReady === false,
              {
                weight: 3,
                expected: "false",
                actual: String(report?.filingReady),
              },
            ),
            makeAssertion(
              "Flagged at least one critical or major defect",
              severeIssues.length >= 1,
              {
                weight: 2,
                expected: ">= 1 critical/major issue",
                actual: String(severeIssues.length),
              },
            ),
          ];

          return {
            assertions,
            promptTokens: res.usage?.promptTokens ?? 0,
            completionTokens: res.usage?.completionTokens ?? 0,
            input: {
              caseTitle: WEAK_CONCLUSORY_CASE_CONTEXT.title,
              draftSectionCount: DEFECTIVE_DRAFT_SECTIONS.length,
            },
            output: {
              overallScore: report?.overallScore,
              filingReady: report?.filingReady,
              iqbalTwombly: report?.iqbalTwombly,
              severeIssueCount: severeIssues.length,
              missingElements: report?.missingElements?.slice(0, 5),
            },
          };
        },
      },
    ],
  },
];

export async function runLiveAiCase(
  suite: LiveEvalSuiteDefinition,
  evalCase: LiveEvalCaseDef,
  provider: IAiProvider | null,
  skipReason?: string,
): Promise<EvalCaseOutcome> {
  if (!provider) {
    return {
      suiteId: suite.id,
      suiteName: suite.name,
      caseId: evalCase.id,
      caseName: evalCase.name,
      category: "live_ai",
      passed: true,
      skipped: true,
      score: 0,
      durationMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      assertions: [
        {
          name: "Live AI provider configured",
          pass: true,
          weight: 1,
          detail: skipReason ?? "Skipped (deterministic-only mode)",
        },
      ],
    };
  }

  const start = Date.now();
  try {
    const res = await evalCase.execute(provider);
    const durationMs = Date.now() - start;
    const score = computeAssertionScore(res.assertions);
    const passed =
      res.assertions.length > 0 && res.assertions.every((a) => a.pass);

    return {
      suiteId: suite.id,
      suiteName: suite.name,
      caseId: evalCase.id,
      caseName: evalCase.name,
      category: "live_ai",
      passed,
      skipped: false,
      score,
      durationMs,
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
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
      category: "live_ai",
      passed: false,
      skipped: false,
      score: 0,
      durationMs,
      promptTokens: 0,
      completionTokens: 0,
      assertions: [
        {
          name: "Live AI provider call succeeded",
          pass: false,
          weight: 1,
          detail: message,
        },
      ],
      error: message,
    };
  }
}
