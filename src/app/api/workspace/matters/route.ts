import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import {
  WORKSPACE_CASE_LIST_CACHE_HEADERS,
  buildWorkspaceCaseListPayload,
} from "@/lib/workspace/workspace-case-list-response";
import { getWorkspaceMattersDirectoryRows } from "@/lib/workspace/workspace-home-cases";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: WORKSPACE_CASE_LIST_CACHE_HEADERS },
    );
  }

  try {
    const payload = await buildWorkspaceCaseListPayload(
      session,
      getWorkspaceMattersDirectoryRows,
    );
    return NextResponse.json(payload, {
      headers: WORKSPACE_CASE_LIST_CACHE_HEADERS,
    });
  } catch (error) {
    console.error("Workspace matters GET error:", error);
    return NextResponse.json(
      {
        error:
          "Could not load cases. Confirm the database schema is up to date (run `npx prisma db push`).",
      },
      { status: 500, headers: WORKSPACE_CASE_LIST_CACHE_HEADERS },
    );
  }
}