import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { loadOrgAnalyticsSummary } from "@/lib/analytics/org-summary";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await loadOrgAnalyticsSummary(session.orgId);
  return NextResponse.json(summary);
}
