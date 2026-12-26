import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { MAX_GRANOLA_KEY_LENGTH, canManageOwnGranolaKey } from "@/lib/auth/roles";
import {
  clearUserGranolaApiKey,
  getUserGranolaStatus,
  saveUserGranolaApiKey,
} from "@/lib/integrations/granola-user-key";

const FORBIDDEN_FIELDS = [
  "provider",
  "model",
  "analysisModel",
  "draftingModel",
  "temperature",
  "openaiApiKey",
  "openrouterApiKey",
  "anthropicApiKey",
  "organizationId",
  "userId",
] as const;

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
  if (!canManageOwnGranolaKey(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const record = body as Record<string, unknown>;
  for (const field of FORBIDDEN_FIELDS) {
    if (record[field] !== undefined) {
      return NextResponse.json(
        {
          error:
            "Only your personal Granola API key can be updated here. Platform AI keys are managed by Super Admin.",
        },
        { status: 403 },
      );
    }
  }

  if (record.clear === true) {
    const status = await clearUserGranolaApiKey(session.id);
    return NextResponse.json(status);
  }

  const rawKey = typeof record.apiKey === "string" ? record.apiKey.trim() : "";
  if (!rawKey) {
    return NextResponse.json(
      { error: "Enter a Granola API key to save, or remove the existing key." },
      { status: 400 },
    );
  }
  if (rawKey.length > MAX_GRANOLA_KEY_LENGTH) {
    return NextResponse.json(
      {
        error: `Granola API key must be ${MAX_GRANOLA_KEY_LENGTH} characters or fewer.`,
      },
      { status: 400 },
    );
  }
  if (/\s/.test(rawKey)) {
    return NextResponse.json(
      { error: "Granola API key cannot contain whitespace." },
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
  if (!canManageOwnGranolaKey(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = await clearUserGranolaApiKey(session.id);
  return NextResponse.json(status);
}
