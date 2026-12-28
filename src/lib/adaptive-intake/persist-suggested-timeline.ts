import { prisma } from "@/lib/prisma";

type SuggestedTimeline = {
  date?: string | null;
  title?: string;
  description?: string;
};

export async function persistSuggestedTimelineEntries(
  caseId: string,
  suggested: SuggestedTimeline[],
): Promise<void> {
  const data = suggested
    .filter((t) => typeof t.title === "string" && t.title.trim())
    .map((t) => ({
      caseId,
      date:
        t.date && !Number.isNaN(new Date(t.date).getTime())
          ? new Date(t.date)
          : new Date(),
      title: t.title!.trim(),
      description:
        typeof t.description === "string" ? t.description.trim() : "",
    }));

  if (data.length === 0) return;

  try {
    await prisma.timelineEntry.createMany({ data });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "unknown";
    console.warn("Adaptive intake: skipped timeline persistence", { caseId, code });
  }
}