import type { CaseIntakeSuggestion } from "@/lib/ai/intake-schemas";

export type ClientIntakeSessionMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type ClientIntakeQuestion = {
  id: string;
  prompt: string;
  whyItMatters?: string;
};

export type EvidenceNeed = { title: string; reason: string };

export type AccumulatedClientIntake = {
  facts: Array<{
    statement: string;
    category: string;
    date?: string | null;
  }>;
  timeline: Array<{
    date: string;
    title: string;
    description?: string | null;
  }>;
  witnesses: Array<{
    name: string;
    contact?: string | null;
    statement?: string | null;
  }>;
  damages: Array<{
    category: string;
    amount: number;
    description?: string | null;
  }>;
};

export type ClientIntakePrefill = CaseIntakeSuggestion & {
  partyRole?: "PLAINTIFF" | "DEFENDANT";
};

export const emptyAccumulatedIntake = (): AccumulatedClientIntake => ({
  facts: [],
  timeline: [],
  witnesses: [],
  damages: [],
});