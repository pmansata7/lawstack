import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  getPlatformEnvStatus,
  isValidAiProvider,
  listOrganizationAiSettingsForSuperAdmin,
  updateOrganizationAiSettingForSuperAdmin,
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

  const [organizations, platformEnv] = await Promise.all([
    listOrganizationAiSettingsForSuperAdmin(),
    Promise.resolve(getPlatformEnvStatus()),
  ]);

  return NextResponse.json({
    platformEnv,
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
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Organization not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ settings: updated });
}
