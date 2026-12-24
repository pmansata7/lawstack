import "server-only";

import { prisma } from "@/lib/prisma";
import { isOrgOpenAiTtsConfigured } from "@/lib/client-intake/resolve-ai-provider";

export type PublicVoiceIntakeConfig = {
  phoneEnabled: boolean;
  phoneNumber: string | null;
  ttsAvailable: boolean;
  webhookBaseConfigured: boolean;
};

export type OrgTwilioCredentials = {
  accountSid: string;
  authToken: string;
  phoneNumber: string;
};

export function getTwilioWebhookBaseUrl(): string | null {
  const raw =
    process.env.TWILIO_WEBHOOK_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!raw) return null;
  return raw.replace(/\/$/, "");
}

async function loadOrgTwilio(
  organizationId: string,
): Promise<OrgTwilioCredentials | null> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      twilioAccountSid: true,
      twilioAuthToken: true,
      twilioPhoneNumber: true,
    },
  });
  if (
    !org?.twilioAccountSid?.trim() ||
    !org?.twilioAuthToken?.trim() ||
    !org?.twilioPhoneNumber?.trim()
  ) {
    return null;
  }
  return {
    accountSid: org.twilioAccountSid.trim(),
    authToken: org.twilioAuthToken.trim(),
    phoneNumber: org.twilioPhoneNumber.trim(),
  };
}

export async function getOrgTwilioCredentials(
  organizationId: string,
): Promise<OrgTwilioCredentials | null> {
  return loadOrgTwilio(organizationId);
}

export async function isTwilioVoiceConfiguredForOrg(
  organizationId: string,
): Promise<boolean> {
  const creds = await loadOrgTwilio(organizationId);
  return Boolean(creds && getTwilioWebhookBaseUrl());
}

export async function findOrganizationIdByTwilioToNumber(
  calledNumber: string,
): Promise<string | null> {
  const normalized = calledNumber.replace(/\s/g, "");
  const org = await prisma.organization.findFirst({
    where: { twilioPhoneNumber: normalized },
    select: { id: true },
  });
  if (org) return org.id;
  const withPlus = normalized.startsWith("+") ? normalized : `+${normalized}`;
  const orgPlus = await prisma.organization.findFirst({
    where: { twilioPhoneNumber: withPlus },
    select: { id: true },
  });
  return orgPlus?.id ?? null;
}

export function twilioIntakeWebhookUrl(token: string): string | null {
  const base = getTwilioWebhookBaseUrl();
  if (!base) return null;
  return `${base}/api/twilio/voice/intake?token=${encodeURIComponent(token)}`;
}

export async function getPublicVoiceIntakeConfig(
  organizationId: string,
): Promise<PublicVoiceIntakeConfig> {
  const creds = await loadOrgTwilio(organizationId);
  const webhookBaseConfigured = Boolean(getTwilioWebhookBaseUrl());
  const phoneEnabled = Boolean(creds && webhookBaseConfigured);
  const ttsAvailable = await isOrgOpenAiTtsConfigured(organizationId);
  return {
    phoneEnabled,
    phoneNumber: phoneEnabled ? creds!.phoneNumber : null,
    ttsAvailable,
    webhookBaseConfigured,
  };
}