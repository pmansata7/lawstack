import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { getUserGranolaApiKey } from "@/lib/integrations/granola-user-key";
import { listGranolaNotes } from "@/lib/transcripts/granola-client";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cursor = new URL(req.url).searchParams.get("cursor");
  const apiKey = await getUserGranolaApiKey(session.id);
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Connect your personal Granola API key in Settings → Integrations to browse notes, or upload a Granola JSON export file instead.",
        configured: false,
      },
      { status: 400 },
    );
  }

  try {
    const { notes, nextCursor } = await listGranolaNotes(apiKey, {
      limit: 40,
      cursor,
    });
    return NextResponse.json({
      configured: true,
      notes: notes.map((n) => ({
        id: n.id,
        title: n.title,
        created_at: n.created_at,
        summary_text: n.summary_text,
      })),
      nextCursor,
    });
  } catch (err) {
    console.error("Granola list error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to list Granola notes",
      },
      { status: 502 },
    );
  }
}
