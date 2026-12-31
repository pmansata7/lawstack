import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth/get-request-user";
import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  getPlatformEnvStatus,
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

  const [organizations, platformEnv] = await Promise.all([
    listOrganizationAiSettingsForSuperAdmin(),
    getPlatformEnvStatus(),
  ]);

  return NextResponse.json({
    platformEnv,
    organizations,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireSuperAdminUser(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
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

  const platformEnv = await updatePlatformAiConfigForSuperAdmin(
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
      openaiSecret:
        typeof body.openaiSecret === "string" ? body.openaiSecret : undefined,
      clearOpenaiSecret: Boolean(body.clearOpenaiSecret),
      restoreOpenaiEnv: Boolean(body.restoreOpenaiEnv),
      openrouterSecret:
        typeof body.openrouterSecret === "string"
          ? body.openrouterSecret
          : undefined,
      clearOpenrouterSecret: Boolean(body.clearOpenrouterSecret),
      restoreOpenrouterEnv: Boolean(body.restoreOpenrouterEnv),
      cartesiaSecret:
        typeof body.cartesiaSecret === "string" ? body.cartesiaSecret : undefined,
      clearCartesiaSecret: Boolean(body.clearCartesiaSecret),
      restoreCartesiaEnv: Boolean(body.restoreCartesiaEnv),
      anthropicSecret:
        typeof body.anthropicSecret === "string"
          ? body.anthropicSecret
          : undefined,
      clearAnthropicSecret: Boolean(body.clearAnthropicSecret),
      restoreAnthropicEnv: Boolean(body.restoreAnthropicEnv),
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
      restoreBedrockEnv: Boolean(body.restoreBedrockEnv),
      intakeVoiceProvider:
        typeof body.intakeVoiceProvider === "string" ||
        body.intakeVoiceProvider === null
          ? body.intakeVoiceProvider
          : undefined,
      intakeCartesiaModel:
        typeof body.intakeCartesiaModel === "string" ||
        body.intakeCartesiaModel === null
          ? body.intakeCartesiaModel
          : undefined,
      intakeCartesiaSttModel:
        typeof body.intakeCartesiaSttModel === "string" ||
        body.intakeCartesiaSttModel === null
          ? body.intakeCartesiaSttModel
          : undefined,
      intakeCartesiaVoiceId:
        typeof body.intakeCartesiaVoiceId === "string" ||
        body.intakeCartesiaVoiceId === null
          ? body.intakeCartesiaVoiceId
          : undefined,
      intakeCartesiaApiVersion:
        typeof body.intakeCartesiaApiVersion === "string" ||
        body.intakeCartesiaApiVersion === null
          ? body.intakeCartesiaApiVersion
          : undefined,
      intakeOpenAiTtsModel:
        typeof body.intakeOpenAiTtsModel === "string" ||
        body.intakeOpenAiTtsModel === null
          ? body.intakeOpenAiTtsModel
          : undefined,
      intakeOpenAiTtsVoice:
        typeof body.intakeOpenAiTtsVoice === "string" ||
        body.intakeOpenAiTtsVoice === null
          ? body.intakeOpenAiTtsVoice
          : undefined,
      resendSecret:
        typeof body.resendSecret === "string" ? body.resendSecret : undefined,
      clearResendSecret: Boolean(body.clearResendSecret),
      restoreResendEnv: Boolean(body.restoreResendEnv),
      emailFrom:
        typeof body.emailFrom === "string" || body.emailFrom === null
          ? body.emailFrom
          : undefined,
      emailReplyTo:
        typeof body.emailReplyTo === "string" || body.emailReplyTo === null
          ? body.emailReplyTo
          : undefined,
      supabaseAuthHookSecret:
        typeof body.supabaseAuthHookSecret === "string"
          ? body.supabaseAuthHookSecret
          : undefined,
      clearSupabaseAuthHookSecret: Boolean(body.clearSupabaseAuthHookSecret),
      restoreSupabaseAuthHookEnv: Boolean(body.restoreSupabaseAuthHookEnv),
      twilioAccountSid:
        typeof body.twilioAccountSid === "string"
          ? body.twilioAccountSid
          : undefined,
      twilioAuthToken:
        typeof body.twilioAuthToken === "string" ? body.twilioAuthToken : undefined,
      clearTwilioCredentials: Boolean(body.clearTwilioCredentials),
      restoreTwilioEnv: Boolean(body.restoreTwilioEnv),
      twilioPhoneNumber:
        typeof body.twilioPhoneNumber === "string" ||
        body.twilioPhoneNumber === null
          ? body.twilioPhoneNumber
          : undefined,
      twilioWebhookBaseUrl:
        typeof body.twilioWebhookBaseUrl === "string" ||
        body.twilioWebhookBaseUrl === null
          ? body.twilioWebhookBaseUrl
          : undefined,
    },
    auth.user.email ?? "super-admin",
  );

  const organizations = await listOrganizationAiSettingsForSuperAdmin();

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
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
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
    resetToPlatformDefault: Boolean(body.resetToPlatformDefault),
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Organization not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ settings: updated });
}
