import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadWorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";
import { loadWorkspaceAiSummary } from "@/lib/workspace/ai-summary";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [metrics, orgMemberCount, aiSummary] = await Promise.all([
      loadWorkspaceOrgMetrics(session),
      prisma.orgMember.count({ where: { organizationId: session.orgId } }),
      loadWorkspaceAiSummary(session),
    ]);
    return NextResponse.json({ ...metrics, orgMemberCount, ...aiSummary });
  } catch (error) {
    console.error("Workspace org-metrics GET error:", error);
    return NextResponse.json(
      { error: "Failed to load workspace metrics" },
      { status: 500 },
    );
  }
}