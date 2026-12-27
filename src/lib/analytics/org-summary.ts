import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type OrgAnalyticsSummary = {
  periodDays: number;
  casesCreated: number;
  draftsGenerated: number;
  analysesRun: number;
  intakeCompleted: number;
  events: Array<{ name: string; count: number }>;
};

export const loadOrgAnalyticsSummary = cache(
  async (organizationId: string): Promise<OrgAnalyticsSummary> => {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [events, casesCreated] = await Promise.all([
      prisma.analyticsEvent.groupBy({
        by: ["name"],
        where: {
          organizationId,
          createdAt: { gte: since },
        },
        _count: { name: true },
      }),
      prisma.case.count({
        where: { organizationId, createdAt: { gte: since } },
      }),
    ]);

    const draftsGenerated =
      events.find((e) => e.name === "draft.generated")?._count.name ?? 0;
    const analysesRun =
      events.find((e) => e.name === "analysis.run")?._count.name ?? 0;
    const intakeCompleted =
      events.find((e) => e.name === "intake.session_completed")?._count.name ??
      0;

    return {
      periodDays: 30,
      casesCreated,
      draftsGenerated,
      analysesRun,
      intakeCompleted,
      events: events.map((e) => ({ name: e.name, count: e._count.name })),
    };
  },
);