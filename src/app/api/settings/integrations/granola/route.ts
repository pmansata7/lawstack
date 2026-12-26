import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import {
  clearUserGranolaApiKey,
  getUserGranolaStatus,
  saveUserGranolaApiKey,
} from "@/lib/integrations/granola-user-key";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = await getUserGranolaStatus(session.id);
  return NextResponse.json(status);
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  if (body.clear === true) {
    const status = await clearUserGranolaApiKey(session.id);
    return NextResponse.json(status);
  }

  const rawKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!rawKey) {
    return NextResponse.json(
      { error: "Enter a Granola API key to save, or remove the existing key." },
      { status: 400 },
    );
  }

  const status = await saveUserGranolaApiKey(session.id, rawKey);
  return NextResponse.json(status);
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = await clearUserGranolaApiKey(session.id);
  return NextResponse.json(status);
}
