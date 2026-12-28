import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadWorkspaceOrgMetrics } from "@/lib/workspace/org-metrics";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [metrics, orgMemberCount] = await Promise.all([
      loadWorkspaceOrgMetrics(session),
      prisma.orgMember.count({ where: { organizationId: session.orgId } }),
    ]);
    return NextResponse.json({ ...metrics, orgMemberCount });
  } catch (error) {
    console.error("Workspace org-metrics GET error:", error);
    return NextResponse.json(
      { error: "Failed to load workspace metrics" },
      { status: 500 },
    );
  }
}