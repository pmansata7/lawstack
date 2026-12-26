import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  getPlatformAiStatusForSuperAdmin,
  isValidAiProvider,
  listOrganizationAiSettingsForSuperAdmin,
  updateOrganizationAiSettingForSuperAdmin,
  updatePlatformAiConfigForSuperAdmin,
} from "@/lib/admin/ai-settings-admin";
import { prisma } from "@/lib/prisma";

async function requireSuperAdminUser(req: NextRequest) {
  const user = await getRequestUser(req);
  if (!user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!isSuperAdminEmail(user.email)) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: super admin access required" },
        { status: 403 },
      ),
    };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const [organizations, platformConfig] = await Promise.all([
    listOrganizationAiSettingsForSuperAdmin(),
    getPlatformAiStatusForSuperAdmin(),
  ]);

  return NextResponse.json({
    platformConfig,
    organizations,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (
    body.defaultProvider !== undefined &&
    body.defaultProvider !== null &&
    !isValidAiProvider(body.defaultProvider)
  ) {
    return NextResponse.json(
      { error: "Invalid default AI provider" },
      { status: 400 },
    );
  }

  const platformConfig = await updatePlatformAiConfigForSuperAdmin(
    {
      defaultProvider:
        typeof body.defaultProvider === "string" || body.defaultProvider === null
          ? body.defaultProvider
          : undefined,
      defaultModel:
        typeof body.defaultModel === "string" || body.defaultModel === null
          ? body.defaultModel
          : undefined,
      clearDefaultModel: Boolean(body.clearDefaultModel),
      openaiApiKey:
        typeof body.openaiApiKey === "string" ? body.openaiApiKey : undefined,
      clearOpenaiApiKey: Boolean(body.clearOpenaiApiKey),
      openrouterApiKey:
        typeof body.openrouterApiKey === "string"
          ? body.openrouterApiKey
          : undefined,
      clearOpenrouterApiKey: Boolean(body.clearOpenrouterApiKey),
      anthropicApiKey:
        typeof body.anthropicApiKey === "string"
          ? body.anthropicApiKey
          : undefined,
      clearAnthropicApiKey: Boolean(body.clearAnthropicApiKey),
      awsAccessKeyId:
        typeof body.awsAccessKeyId === "string"
          ? body.awsAccessKeyId
          : undefined,
      awsSecretAccessKey:
        typeof body.awsSecretAccessKey === "string"
          ? body.awsSecretAccessKey
          : undefined,
      awsRegion:
        typeof body.awsRegion === "string" || body.awsRegion === null
          ? body.awsRegion
          : undefined,
      clearBedrockCredentials: Boolean(body.clearBedrockCredentials),
      granolaApiKey:
        typeof body.granolaApiKey === "string" ? body.granolaApiKey : undefined,
      clearGranolaApiKey: Boolean(body.clearGranolaApiKey),
    },
    auth.user.email ?? "super-admin",
  );

  const organizations = await listOrganizationAiSettingsForSuperAdmin();

  return NextResponse.json({
    platformConfig,
    organizations,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  let organizationId =
    typeof body.organizationId === "string" ? body.organizationId.trim() : "";

  if (!organizationId) {
    const member = await prisma.orgMember.findFirst({
      where: { userId: auth.user.id },
      select: { organizationId: true },
    });
    organizationId = member?.organizationId ?? "";
  }

  if (!organizationId) {
    return NextResponse.json(
      { error: "organizationId is required" },
      { status: 400 },
    );
  }

  if (body.provider !== undefined && !isValidAiProvider(body.provider)) {
    return NextResponse.json(
      { error: "Invalid AI provider" },
      { status: 400 },
    );
  }

  const updated = await updateOrganizationAiSettingForSuperAdmin({
    organizationId,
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
    resetToPlatformDefaults: Boolean(body.resetToPlatformDefaults),
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Organization not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ settings: updated });
}
