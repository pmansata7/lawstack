import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { isSuperAdminSession } from "@/lib/auth/super-admin";
import {
  isValidAiProvider,
  updateOrganizationAiSettingForSuperAdmin,
} from "@/lib/admin/ai-settings-admin";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session)) {
    return NextResponse.json(
      { error: "Forbidden: super admin access required" },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (body.provider !== undefined && !isValidAiProvider(body.provider)) {
    return NextResponse.json({ error: "Invalid AI provider" }, { status: 400 });
  }

  const updated = await updateOrganizationAiSettingForSuperAdmin({
    organizationId: session.orgId,
    provider: typeof body.provider === "string" ? body.provider : undefined,
    model: typeof body.model === "string" ? body.model : undefined,
    analysisModel:
      typeof body.analysisModel === "string" || body.analysisModel === null
        ? body.analysisModel
        : undefined,
    draftingModel:
      typeof body.draftingModel === "string" || body.draftingModel === null
        ? body.draftingModel
        : undefined,
    temperature:
      typeof body.temperature === "number" ? body.temperature : undefined,
    apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
    granolaApiKey:
      typeof body.granolaApiKey === "string" ? body.granolaApiKey : undefined,
    clearApiKey: Boolean(body.clearApiKey),
    clearGranolaApiKey: Boolean(body.clearGranolaApiKey),
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Organization not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ settings: updated });
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session)) {
    return NextResponse.json(
      { error: "Forbidden: super admin access required" },
      { status: 403 },
    );
  }

  const settings = await prisma.aiSetting.findUnique({
    where: { organizationId: session.orgId },
  });

  return NextResponse.json({
    settings: settings
      ? {
          provider: settings.provider,
          model: settings.model,
          analysisModel: settings.analysisModel,
          draftingModel: settings.draftingModel,
          temperature: settings.temperature,
          hasApiKey: !!settings.apiKey,
          hasGranolaApiKey: !!settings.granolaApiKey,
        }
      : null,
  });
}
