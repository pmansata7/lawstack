import { z } from "zod";

const evidenceTypeSchema = z.enum([
  "DOCUMENT",
  "TIMELINE",
  "WITNESS",
  "DAMAGES",
  "PHOTO",
  "VIDEO",
  "AUDIO",
  "OTHER",
]);

export const publicIntakeEvidenceFieldsSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  type: evidenceTypeSchema.optional(),
  relativePath: z.string().trim().min(1).max(2000).optional(),
});

export type PublicIntakeEvidenceFields = z.infer<
  typeof publicIntakeEvidenceFieldsSchema
>;

export function parsePublicIntakeEvidenceFields(
  raw: Record<string, unknown>,
):
  | { ok: true; value: PublicIntakeEvidenceFields }
  | { ok: false; error: string } {
  const parsed = publicIntakeEvidenceFieldsSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first?.message ?? "Invalid upload fields.",
    };
  }
  return { ok: true, value: parsed.data };
}