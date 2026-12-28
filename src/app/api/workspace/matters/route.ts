import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getAccessibleCaseCount } from "@/lib/workspace/org-metrics";
import {
  getWorkspaceMattersDirectoryRows,
  serializeWorkspaceHomeCaseRow,
} from "@/lib/workspace/workspace-home-cases";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [totalCaseCount, rows] = await Promise.all([
      getAccessibleCaseCount(session),
      getWorkspaceMattersDirectoryRows(session),
    ]);

    return NextResponse.json({
      cases: rows.map(serializeWorkspaceHomeCaseRow),
      totalCaseCount,
      truncated: totalCaseCount > rows.length,
    });
  } catch (error) {
    console.error("Workspace matters GET error:", error);
    return NextResponse.json(
      {
        error:
          "Could not load cases. Confirm the database schema is up to date (run `npx prisma db push`).",
      },
      { status: 500 },
    );
  }
}