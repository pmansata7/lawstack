export const FACT_CATEGORY_VALUES = [
  "INCIDENT",
  "BACKGROUND",
  "DAMAGES",
  "PROCEDURAL",
  "WITNESS",
  "DOCUMENT",
  "OTHER",
] as const;

export type FactCategoryValue = (typeof FACT_CATEGORY_VALUES)[number];

const VALID_FACT_CATEGORIES = new Set<string>(FACT_CATEGORY_VALUES);

/** Coerce model output to a valid Prisma FactCategory (case-insensitive). */
export function coerceFactCategory(value: unknown): FactCategoryValue {
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (VALID_FACT_CATEGORIES.has(upper)) {
      return upper as FactCategoryValue;
    }
  }
  return "OTHER";
}