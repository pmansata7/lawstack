import {
  CLAIM_TEMPLATES,
  getClaimTemplatesForCourtType,
  resolveCourtType,
  type CaseCourtType,
} from "@/lib/legal/claim-templates";
import type { ClientIntakePrefill } from "@/lib/client-intake/types";
import type { CreateCaseClaimInput } from "@/lib/cases/create-case";

export function buildClaimsFromPrefill(
  prefill: ClientIntakePrefill,
  jurisdiction: string,
): CreateCaseClaimInput[] {
  const courtType = resolveCourtType(
    prefill.courtType as CaseCourtType,
    jurisdiction,
  );
  const allowed = new Set(
    getClaimTemplatesForCourtType(courtType).map((c) => c.type),
  );

  return prefill.claimTypes
    .map((type) => CLAIM_TEMPLATES.find((c) => c.type === type))
    .filter((c) => c && allowed.has(c.type))
    .map((c) => ({
      claimType: c!.type,
      jurisdiction,
      elements: c!.elements.map((e) => ({
        element: e.element,
        description: e.description,
        satisfied: false,
      })),
    }));
}